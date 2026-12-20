import Foundation
import Network
import Security
import Darwin

/// Встроенный OTA-сервер на Network.framework.
/// Сохраняет маршруты appleseum v1.2.1:
///   GET {prefix}/                   — компактная веб-страница для Safari (2-device LAN режим)
///   GET {prefix}/manifest/:id.plist — XML manifest для itms-services://
///   GET {prefix}/ipa/:id.ipa        — потоковая отдача .ipa с поддержкой Content-Length
actor LocalOTAServer {
    private var listener: NWListener?
    private var config = ServerConfiguration()
    private var registry: [UUID: DownloadEntry] = [:]
    private let onLog: @Sendable (OTAAccessLogEntry) -> Void
    private let queue = DispatchQueue(label: "io.github.hyperioncs.appleseum.ota-server", qos: .userInitiated)

    private(set) var isRunning: Bool = false

    init(onLog: @escaping @Sendable (OTAAccessLogEntry) -> Void) {
        self.onLog = onLog
    }

    func updateRegistry(_ entries: [DownloadEntry]) {
        var map: [UUID: DownloadEntry] = [:]
        for entry in entries {
            map[entry.id] = entry
        }
        registry = map
    }

    func start(configuration: ServerConfiguration, tlsIdentity: SecIdentity? = nil) throws {
        stop()
        config = configuration

        guard let nwPort = NWEndpoint.Port(rawValue: configuration.port) else {
            throw URLError(.cannotConnectToHost)
        }

        let parameters: NWParameters
        if configuration.useTLS, let identity = tlsIdentity {
            let tlsOptions = NWProtocolTLS.Options()
            if let secIdentity = sec_identity_create(identity) {
                sec_protocol_options_set_local_identity(tlsOptions.securityProtocolOptions, secIdentity)
            }
            parameters = NWParameters(tls: tlsOptions, tcp: NWProtocolTCP.Options())
        } else {
            parameters = .tcp
        }

        parameters.allowLocalEndpointReuse = true
        if configuration.mode == .localSingleDevice {
            parameters.requiredLocalEndpoint = .hostPort(host: .ipv4(.loopback), port: nwPort)
        }

        let newListener = try NWListener(using: parameters, on: nwPort)
        newListener.newConnectionHandler = { [weak self] connection in
            Task {
                await self?.handleConnection(connection)
            }
        }
        newListener.stateUpdateHandler = { [weak self] state in
            Task {
                await self?.updateRunningState(state)
            }
        }

        listener = newListener
        newListener.start(queue: queue)
    }

    func stop() {
        listener?.cancel()
        listener = nil
        isRunning = false
    }

    private func updateRunningState(_ state: NWListener.State) {
        switch state {
        case .ready: isRunning = true
        case .failed, .cancelled: isRunning = false
        default: break
        }
    }

    private func handleConnection(_ connection: NWConnection) {
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 16_384) { [weak self] data, _, _, _ in
            guard let self, let data, let requestText = String(data: data, encoding: .utf8) else {
                connection.cancel()
                return
            }
            Task {
                await self.route(rawRequest: requestText, over: connection)
            }
        }
    }

    private func route(rawRequest: String, over connection: NWConnection) {
        let lines = rawRequest.components(separatedBy: "\r\n")
        guard let requestLine = lines.first?.components(separatedBy: " "), requestLine.count >= 2 else {
            send(status: "400 Bad Request", contentType: "text/plain", body: Data("Bad Request".utf8), over: connection)
            return
        }

        let method = requestLine[0]
        var path = requestLine[1].components(separatedBy: "?").first ?? "/"
        let prefix = config.normalizedPrefix
        if !prefix.isEmpty && path.hasPrefix(prefix) {
            path.removeFirst(prefix.count)
            if path.isEmpty { path = "/" }
        }

        let client = String(describing: connection.endpoint)

        if path == "/" || path == "/health" {
            let html = renderSafariPortalHTML()
            log(method: method, path: path, status: 200, client: client)
            send(status: "200 OK", contentType: "text/html; charset=utf-8", body: Data(html.utf8), over: connection)
            return
        }

        if path.hasPrefix("/manifest/"), path.hasSuffix(".plist") {
            let idString = path.replacingOccurrences(of: "/manifest/", with: "").replacingOccurrences(of: ".plist", with: "")
            guard let uuid = UUID(uuidString: idString),
                  let entry = registry[uuid],
                  let baseURL = config.resolvedBaseURL(lanIP: NetworkInfo.primaryLANAddress()) else {
                log(method: method, path: path, status: 404, client: client)
                send(status: "404 Not Found", contentType: "text/plain", body: Data("Manifest not found".utf8), over: connection)
                return
            }

            let ipaURL = baseURL.appendingPathComponent("ipa/\(entry.id.uuidString).ipa")
            do {
                let plist = try ManifestBuilder.buildPlistData(
                    ipaURL: ipaURL,
                    bundleIdentifier: entry.bundleIdentifier,
                    version: entry.version,
                    title: entry.displayName
                )
                log(method: method, path: path, status: 200, client: client)
                send(status: "200 OK", contentType: "application/xml; charset=utf-8", body: plist, over: connection)
            } catch {
                log(method: method, path: path, status: 500, client: client)
                send(status: "500 Internal Server Error", contentType: "text/plain", body: Data(error.localizedDescription.utf8), over: connection)
            }
            return
        }

        if path.hasPrefix("/ipa/"), path.hasSuffix(".ipa") {
            let idString = path.replacingOccurrences(of: "/ipa/", with: "").replacingOccurrences(of: ".ipa", with: "")
            guard let uuid = UUID(uuidString: idString),
                  let entry = registry[uuid],
                  let fileURL = entry.localIPAURL,
                  let attrs = try? FileManager.default.attributesOfItem(atPath: fileURL.path),
                  let size = attrs[.size] as? Int64 else {
                log(method: method, path: path, status: 404, client: client)
                send(status: "404 Not Found", contentType: "text/plain", body: Data("IPA not found".utf8), over: connection)
                return
            }

            log(method: method, path: path, status: 200, client: client)
            streamFile(url: fileURL, size: size, contentType: "application/octet-stream", over: connection)
            return
        }

        log(method: method, path: path, status: 404, client: client)
        send(status: "404 Not Found", contentType: "text/plain", body: Data("Not Found".utf8), over: connection)
    }

    private func send(status: String, contentType: String, body: Data, over connection: NWConnection) {
        let header = "HTTP/1.1 \(status)\r\nContent-Type: \(contentType)\r\nContent-Length: \(body.count)\r\nConnection: close\r\n\r\n"
        var payload = Data(header.utf8)
        payload.append(body)
        connection.send(content: payload, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    private final class SendableFileHandle: @unchecked Sendable {
        let handle: FileHandle
        init(_ handle: FileHandle) { self.handle = handle }
        func readChunk(maxBytes: Int) -> Data? {
            try? handle.read(upToCount: maxBytes)
        }
        func close() {
            try? handle.close()
        }
    }

    private func streamFile(url: URL, size: Int64, contentType: String, over connection: NWConnection) {
        let header = "HTTP/1.1 200 OK\r\nContent-Type: \(contentType)\r\nContent-Length: \(size)\r\nAccept-Ranges: bytes\r\nConnection: close\r\n\r\n"
        guard let rawHandle = try? FileHandle(forReadingFrom: url) else {
            connection.cancel()
            return
        }
        let boxed = SendableFileHandle(rawHandle)

        connection.send(content: Data(header.utf8), completion: .contentProcessed { _ in
            Self.sendNextChunk(handle: boxed, over: connection)
        })
    }

    private static func sendNextChunk(handle: SendableFileHandle, over connection: NWConnection) {
        let chunkSize = 256 * 1024
        guard let chunk = handle.readChunk(maxBytes: chunkSize), !chunk.isEmpty else {
            handle.close()
            connection.cancel()
            return
        }
        connection.send(content: chunk, completion: .contentProcessed { error in
            if error != nil {
                handle.close()
                connection.cancel()
            } else {
                sendNextChunk(handle: handle, over: connection)
            }
        })
    }

    private func renderSafariPortalHTML() -> String {
        let rows = registry.values
            .filter { $0.state == .ready }
            .sorted { $0.createdAt > $1.createdAt }
            .map { entry in
                let manifestPath = "\(config.normalizedPrefix)/manifest/\(entry.id.uuidString).plist"
                let base = config.resolvedBaseURL(lanIP: NetworkInfo.primaryLANAddress())?.absoluteString ?? ""
                let fullManifest = base + "/manifest/\(entry.id.uuidString).plist"
                let encoded = fullManifest.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? manifestPath
                return """
                <div style="padding:14px 0;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
                  <div>
                    <div style="font-weight:600;">\(entry.displayName)</div>
                    <div style="font-size:12px;color:#64748b;">\(entry.bundleIdentifier) · v\(entry.version) · \(entry.formattedSize)</div>
                  </div>
                  <a href="itms-services://?action=download-manifest&url=\(encoded)" style="background:#0066cc;color:#fff;padding:8px 14px;border-radius:8px;text-decoration:none;font-size:13px;">Установить</a>
                </div>
                """
            }
            .joined(separator: "\n")

        return """
        <!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Appleseum OTA Portal</title></head>
        <body style="font-family:-apple-system,sans-serif;max-width:560px;margin:24px auto;padding:0 16px;color:#0f172a;">
        <h2 style="margin-bottom:4px;">Appleseum v1.2.1</h2>
        <p style="font-size:13px;color:#64748b;margin-top:0;">Готовые пакеты для установки через Safari</p>
        \(rows.isEmpty ? "<p style='color:#64748b;'>Нет готовых пакетов.</p>" : rows)
        </body></html>
        """
    }

    private func log(method: String, path: String, status: Int, client: String) {
        onLog(OTAAccessLogEntry(timestamp: Date(), method: method, path: path, statusCode: status, client: client))
    }
}

enum NetworkInfo {
    static func primaryLANAddress() -> String? {
        var address: String?
        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddr) == 0, let first = ifaddr else { return nil }
        defer { freeifaddrs(ifaddr) }

        var ptr: UnsafeMutablePointer<ifaddrs>? = first
        while let interface = ptr?.pointee {
            if interface.ifa_addr.pointee.sa_family == UInt8(AF_INET) {
                let name = String(cString: interface.ifa_name)
                if name == "en0" || name == "en1" {
                    var hostname = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                    getnameinfo(interface.ifa_addr, socklen_t(interface.ifa_addr.pointee.sa_len), &hostname, socklen_t(hostname.count), nil, 0, NI_NUMERICHOST)
                    address = String(cString: hostname)
                    break
                }
            }
            ptr = interface.ifa_next
        }
        return address
    }
}
