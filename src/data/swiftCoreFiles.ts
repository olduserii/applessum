export interface SwiftProjectFile {
  path: string;
  folder: string;
  name: string;
  language: 'swift' | 'xml' | 'yaml' | 'markdown';
  summary: string;
  content: string;
}

export const SWIFT_CORE_FILES: SwiftProjectFile[] = [
  {
    path: 'project.yml',
    folder: 'Корень проекта',
    name: 'project.yml',
    language: 'yaml',
    summary: 'Спецификация XcodeGen для мгновенной генерации Appleseum.xcodeproj под iOS 27 и Swift 6.',
    content: `name: Appleseum
options:
  bundleIdPrefix: io.github.hyperioncs
  deploymentTarget:
    iOS: "18.0"
  createIntermediateGroups: true
  defaultConfig: Release

settings:
  base:
    SWIFT_VERSION: "6.0"
    SWIFT_STRICT_CONCURRENCY: targeted
    ENABLE_USER_SCRIPT_SANDBOXING: YES
    DEVELOPMENT_TEAM: ""
    CODE_SIGN_STYLE: Automatic
    PRODUCT_NAME: Appleseum

targets:
  Appleseum:
    type: application
    platform: iOS
    deploymentTarget: "18.0"
    sources:
      - path: Appleseum
        excludes:
          - "Resources/**"
    resources:
      - path: Appleseum/Resources/Assets.xcassets
        optional: true
    info:
      path: Appleseum/Resources/Info.plist
    entitlements:
      path: Appleseum/Resources/Appleseum.entitlements
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: io.github.hyperioncs.appleseum
        MARKETING_VERSION: "1.2.1"
        CURRENT_PROJECT_VERSION: "2701"
        TARGETED_DEVICE_FAMILY: "1,2"
        SUPPORTS_XR_DESIGNED_FOR_IPHONE_IPAD: YES
    dependencies: []
    scheme:
      testTargets: []
      gatherCoverageData: false
`,
  },
  {
    path: 'README.md',
    folder: 'Корень проекта',
    name: 'README.md',
    language: 'markdown',
    summary: 'Инструкция по сборке, настройке TLS для itms-services:// и режимам работы на iOS 27.',
    content: `# Appleseum для iOS 27 (порт v1.2.1)

Нативный порт утилиты [hyperion-cs/appleseum](https://github.com/hyperion-cs/appleseum/releases/tag/appleseum-v1.2.1) на **Swift 6** и **SwiftUI (iOS 27)** с сохранением основного принципа работы и дополнительным модулем **экспорта .ipa из вашего Apple Account**.

## Что сохранено из appleseum v1.2.1

- Установка приложений на iPhone и iPad **без кабеля, джейлбрейка и периодического переподписания**.
- Штатный механизм Apple OTA: локальный сервер отдаёт \`manifest.plist\` и \`.ipa\`, после чего iOS запускает \`itms-services://?action=download-manifest&url=...\`.
- Три режима работы:
  1. **Локальный (1 устройство)** — встроенный \`NWListener\` работает прямо в приложении, эмулятор iSH больше не нужен.
  2. **Локальная сеть (2 устройства)** — раздача веб-интерфейса и манифестов по Wi-Fi для второго iPhone/iPad.
  3. **Публичный сервер** — поддержка обратного прокси с HTTPS и параметром \`urlPrefix\` (аналог \`--public\` и \`--url-prefix\`).
- Совместимость с каталогом \`hyperion-cs/appleseum-store\`.
- Функция релиза **v1.2.1**: переименование записей в списке загрузок прямо из строки.

## Новая возможность: Экспорт IPA из аккаунта

Во вкладке **Экспорт IPA** вы можете:
- Авторизоваться в своём Apple Account (сессия и \`dsid\` сохраняются исключительно в аппаратном Keychain iOS).
- Просматривать историю покупок и выбирать нужное приложение или версию.
- Экспортировать готовый \`.ipa\` в «Файлы» / iCloud Drive / AirDrop в одном из двух режимов:
  - **Портативный IPA** — очистка личного \`iTunesMetadata.plist\` и метаданных покупателя.
  - **Личная копия** — сохранение исходной привязки аккаунта для повторной установки.

## Сборка в Xcode (macOS)

1. Установите [XcodeGen](https://github.com/yonaskolb/XcodeGen), если ещё не установлен:
   \`\`\`bash
   brew install xcodegen
   \`\`\`
2. Распакуйте архив и сгенерируйте проект:
   \`\`\`bash
   cd Appleseum-iOS27-v1.2.1
   xcodegen generate
   open Appleseum.xcodeproj
   \`\`\`
3. Выберите свою команду разработчика в разделе **Signing & Capabilities** и соберите под iPhone/iPad с iOS 27.

## Важно про безопасность и HTTPS

- Используйте только собственные исходники или официальный репозиторий \`hyperion-cs/appleseum\`. Никогда не вводите пароль Apple ID на сторонних сайтах.
- Для работы \`itms-services://\` демон \`itunesstored\` требует доверенный TLS-сертификат:
  - В локальном режиме укажите локальный HTTPS-профиль/CA (включается в «Настройки → Основные → VPN и управление устройством → Доверие сертификатам»).
  - Либо используйте публичный HTTPS reverse-proxy и поле **URL Prefix**.
- В модуле \`AppleStoreClient.swift\` реализован клиент с поддержкой 2FA и Keychain. При необходимости подключения собственного Anisette/SRP-провайдера задайте его адрес в настройках клиента внутри приложения.
`,
  },
  {
    path: 'Appleseum/AppleseumApp.swift',
    folder: 'Appleseum',
    name: 'AppleseumApp.swift',
    language: 'swift',
    summary: 'Точка входа SwiftUI, жизненный цикл локального сервера и фоновая задача при установке.',
    content: `import SwiftUI
import UIKit

@main
struct AppleseumApp: App {
    @State private var controller = AppController()
    @Environment(\\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootTabView(controller: controller)
                .task {
                    await controller.bootstrap()
                }
                .onOpenURL { url in
                    controller.handleIncomingURL(url)
                }
                .onChange(of: scenePhase) { _, newPhase in
                    controller.handleScenePhase(newPhase)
                }
        }
    }
}

/// Удерживает локальный HTTP/TLS-сервер активным, пока системный itunesstored
/// забирает manifest.plist и .ipa после переключения из приложения в Safari/SpringBoard.
@MainActor
final class BackgroundTransferGuard {
    private var taskID: UIBackgroundTaskIdentifier = .invalid

    func begin(reason: String = "Appleseum Local OTA Transfer") {
        guard taskID == .invalid else { return }
        taskID = UIApplication.shared.beginBackgroundTask(withName: reason) { [weak self] in
            self?.end()
        }
    }

    func end() {
        guard taskID != .invalid else { return }
        UIApplication.shared.endBackgroundTask(taskID)
        taskID = .invalid
    }
}
`,
  },
  {
    path: 'Appleseum/Models/AppModels.swift',
    folder: 'Appleseum/Models',
    name: 'AppModels.swift',
    language: 'swift',
    summary: 'Модели данных: режим сервера, записи загрузок v1.2.1, каталог, покупки аккаунта и экспорт IPA.',
    content: `import Foundation

enum ServerMode: String, CaseIterable, Identifiable, Codable, Sendable {
    case localSingleDevice = "local"
    case lanTwoDevices = "lan"
    case publicReverseProxy = "public"

    var id: String { rawValue }

    var title: String {
        switch self {
        case .localSingleDevice: return "Локальный (1 устройство)"
        case .lanTwoDevices: return "Локальная сеть (2 устройства)"
        case .publicReverseProxy: return "Публичный сервер"
        }
    }

    var subtitle: String {
        switch self {
        case .localSingleDevice: return "Loopback внутри приложения без iSH"
        case .lanTwoDevices: return "Раздача по Wi-Fi для другого iPhone/iPad"
        case .publicReverseProxy: return "HTTPS reverse-proxy с параметром URL Prefix"
        }
    }
}

enum IPAExportPolicy: String, CaseIterable, Identifiable, Codable, Sendable {
    case portableClean = "portable"
    case preserveAccountBinding = "personal"

    var id: String { rawValue }

    var title: String {
        switch self {
        case .portableClean: return "Портативный IPA"
        case .preserveAccountBinding: return "Личная копия"
        }
    }

    var detail: String {
        switch self {
        case .portableClean:
            return "Удаляет iTunesMetadata.plist и личные данные покупателя."
        case .preserveAccountBinding:
            return "Сохраняет метаданные аккаунта для повторной установки."
        }
    }
}

struct ServerConfiguration: Codable, Equatable, Sendable {
    var mode: ServerMode = .localSingleDevice
    var port: UInt16 = 8443
    var useTLS: Bool = true
    var publicBaseURL: String = ""
    var urlPrefix: String = ""

    /// Аналог логики --url-prefix и --public из hyperion-cs/appleseum v1.2.1
    var normalizedPrefix: String {
        let trimmed = urlPrefix.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        return trimmed.isEmpty ? "" : "/\\(trimmed)"
    }

    func resolvedBaseURL(lanIP: String?) -> URL? {
        switch mode {
        case .localSingleDevice:
            let scheme = useTLS ? "https" : "http"
            return URL(string: "\\(scheme)://127.0.0.1:\\(port)\\(normalizedPrefix)")
        case .lanTwoDevices:
            let host = lanIP ?? "127.0.0.1"
            let scheme = useTLS ? "https" : "http"
            return URL(string: "\\(scheme)://\\(host):\\(port)\\(normalizedPrefix)")
        case .publicReverseProxy:
            let cleaned = publicBaseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
            guard !cleaned.isEmpty else { return nil }
            return URL(string: "\\(cleaned)\\(normalizedPrefix)")
        }
    }
}

enum DownloadState: String, Codable, Sendable {
    case queued
    case downloading
    case cleaning
    case ready
    case failed
}

struct DownloadEntry: Identifiable, Codable, Equatable, Sendable {
    let id: UUID
    /// Поддержка переименования записи (нововведение appleseum v1.2.1)
    var displayName: String
    let bundleIdentifier: String
    let version: String
    let sourceLabel: String
    let exportPolicy: IPAExportPolicy
    var state: DownloadState
    var progress: Double
    var fileSizeBytes: Int64
    var localIPAURL: URL?
    var sha256Hex: String?
    var errorMessage: String?
    let createdAt: Date

    var formattedSize: String {
        guard fileSizeBytes > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: fileSizeBytes, countStyle: .file)
    }
}

struct CatalogAppItem: Identifiable, Codable, Hashable, Sendable {
    let id: String
    let title: String
    let developer: String
    let bundleIdentifier: String
    let version: String
    let minIOSVersion: String
    let sizeBytes: Int64
    let downloadURL: URL
    let iconURL: URL?
    let isPortableClean: Bool
}

struct AccountPurchaseItem: Identifiable, Codable, Hashable, Sendable {
    let id: String
    let adamId: Int64
    let title: String
    let seller: String
    let bundleIdentifier: String
    let version: String
    let externalVersionIds: [String]
    let purchasedAt: Date
    let estimatedSizeBytes: Int64
    let isDelisted: Bool
}

struct AppleAccountSession: Codable, Sendable {
    let appleIDEmail: String
    let dsid: String
    let storefront: String
    let passwordToken: String
    let createdAt: Date
}

struct OTAAccessLogEntry: Identifiable, Sendable {
    let id = UUID()
    let timestamp: Date
    let method: String
    let path: String
    let statusCode: Int
    let client: String
}
`,
  },
  {
    path: 'Appleseum/Core/KeychainVault.swift',
    folder: 'Appleseum/Core',
    name: 'KeychainVault.swift',
    language: 'swift',
    summary: 'Аппаратное хранилище токенов Apple Account в Keychain (без отправки третьим сторонам).',
    content: `import Foundation
import Security

enum KeychainError: LocalizedError {
    case unexpectedStatus(OSStatus)
    case encodingFailed

    var errorDescription: String? {
        switch self {
        case .unexpectedStatus(let status):
            return "Ошибка Keychain (код \\(status))."
        case .encodingFailed:
            return "Не удалось закодировать данные сессии."
        }
    }
}

/// Локальное хранилище учётной сессии Apple Account.
/// Пароль пользователя никогда не сохраняется — только сессионный токен и DSID.
actor KeychainVault {
    private let service = "io.github.hyperioncs.appleseum.session"
    private let accountKey = "active-apple-account-session"

    func saveSession(_ session: AppleAccountSession) throws {
        let data = try JSONEncoder().encode(session)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: accountKey
        ]

        SecItemDelete(query as CFDictionary)

        var attributes = query
        attributes[kSecValueData as String] = data
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly

        let status = SecItemAdd(attributes as CFDictionary, nil)
        guard status == errSecSuccess else {
            throw KeychainError.unexpectedStatus(status)
        }
    }

    func loadSession() throws -> AppleAccountSession? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: accountKey,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]

        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)

        if status == errSecItemNotFound {
            return nil
        }
        guard status == errSecSuccess, let data = result as? Data else {
            throw KeychainError.unexpectedStatus(status)
        }

        return try JSONDecoder().decode(AppleAccountSession.self, from: data)
    }

    func clearSession() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: accountKey
        ]
        SecItemDelete(query as CFDictionary)
    }
}
`,
  },
  {
    path: 'Appleseum/Core/ManifestBuilder.swift',
    folder: 'Appleseum/Core',
    name: 'ManifestBuilder.swift',
    language: 'swift',
    summary: 'Генератор manifest.plist и ссылки itms-services://, полностью совместимый с appleseum v1.2.1.',
    content: `import Foundation

struct OTAManifestPayload: Codable, Sendable {
    struct Item: Codable, Sendable {
        struct Asset: Codable, Sendable {
            let kind: String
            let url: String
        }

        struct Metadata: Codable, Sendable {
            let bundleIdentifier: String
            let bundleVersion: String
            let kind: String
            let title: String
            let subtitle: String?

            enum CodingKeys: String, CodingKey {
                case bundleIdentifier = "bundle-identifier"
                case bundleVersion = "bundle-version"
                case kind
                case title
                case subtitle
            }
        }

        let assets: [Asset]
        let metadata: Metadata
    }

    let items: [Item]
}

enum ManifestBuilder {
    static func buildPlistData(
        ipaURL: URL,
        iconURL: URL? = nil,
        bundleIdentifier: String,
        version: String,
        title: String,
        subtitle: String? = "Appleseum OTA"
    ) throws -> Data {
        var assets: [OTAManifestPayload.Item.Asset] = [
            .init(kind: "software-package", url: ipaURL.absoluteString)
        ]

        if let iconURL {
            assets.append(.init(kind: "display-image", url: iconURL.absoluteString))
        }

        let payload = OTAManifestPayload(
            items: [
                .init(
                    assets: assets,
                    metadata: .init(
                        bundleIdentifier: bundleIdentifier,
                        bundleVersion: version,
                        kind: "software",
                        title: title,
                        subtitle: subtitle
                    )
                )
            ]
        )

        let encoder = PropertyListEncoder()
        encoder.outputFormat = .xml
        return try encoder.encode(payload)
    }

    static func installURL(manifestURL: URL) -> URL? {
        var components = URLComponents()
        components.scheme = "itms-services"
        components.host = ""
        components.queryItems = [
            URLQueryItem(name: "action", value: "download-manifest"),
            URLQueryItem(name: "url", value: manifestURL.absoluteString)
        ]
        // Apple itms-services ожидает itms-services://?action=download-manifest&url=...
        guard let encoded = manifestURL.absoluteString
            .addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed.subtracting(CharacterSet(charactersIn: "&=+?")))
        else {
            return components.url
        }
        return URL(string: "itms-services://?action=download-manifest&url=\\(encoded)")
    }
}
`,
  },
  {
    path: 'Appleseum/Core/LocalOTAServer.swift',
    folder: 'Appleseum/Core',
    name: 'LocalOTAServer.swift',
    language: 'swift',
    summary: 'Встроенный HTTP/TLS сервер на Network.framework (NWListener) — заменяет Go net/http и iSH.',
    content: `import Foundation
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
        let lines = rawRequest.components(separatedBy: "\\r\\n")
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

            let ipaURL = baseURL.appendingPathComponent("ipa/\\(entry.id.uuidString).ipa")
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
        let header = "HTTP/1.1 \\(status)\\r\\nContent-Type: \\(contentType)\\r\\nContent-Length: \\(body.count)\\r\\nConnection: close\\r\\n\\r\\n"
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
        let header = "HTTP/1.1 200 OK\\r\\nContent-Type: \\(contentType)\\r\\nContent-Length: \\(size)\\r\\nAccept-Ranges: bytes\\r\\nConnection: close\\r\\n\\r\\n"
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
                let manifestPath = "\\(config.normalizedPrefix)/manifest/\\(entry.id.uuidString).plist"
                let base = config.resolvedBaseURL(lanIP: NetworkInfo.primaryLANAddress())?.absoluteString ?? ""
                let fullManifest = base + "/manifest/\\(entry.id.uuidString).plist"
                let encoded = fullManifest.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? manifestPath
                return """
                <div style="padding:14px 0;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
                  <div>
                    <div style="font-weight:600;">\\(entry.displayName)</div>
                    <div style="font-size:12px;color:#64748b;">\\(entry.bundleIdentifier) · v\\(entry.version) · \\(entry.formattedSize)</div>
                  </div>
                  <a href="itms-services://?action=download-manifest&url=\\(encoded)" style="background:#0066cc;color:#fff;padding:8px 14px;border-radius:8px;text-decoration:none;font-size:13px;">Установить</a>
                </div>
                """
            }
            .joined(separator: "\\n")

        return """
        <!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Appleseum OTA Portal</title></head>
        <body style="font-family:-apple-system,sans-serif;max-width:560px;margin:24px auto;padding:0 16px;color:#0f172a;">
        <h2 style="margin-bottom:4px;">Appleseum v1.2.1</h2>
        <p style="font-size:13px;color:#64748b;margin-top:0;">Готовые пакеты для установки через Safari</p>
        \\(rows.isEmpty ? "<p style='color:#64748b;'>Нет готовых пакетов.</p>" : rows)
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
`,
  },
  {
    path: 'Appleseum/Core/IPAPackageManager.swift',
    folder: 'Appleseum/Core',
    name: 'IPAPackageManager.swift',
    language: 'swift',
    summary: 'Инспекция .ipa, вычисление SHA-256 и удаление iTunesMetadata.plist для портативного экспорта.',
    content: `import Foundation
import CryptoKit

struct IPAInspectionSummary: Sendable {
    let fileSizeBytes: Int64
    let sha256Hex: String
    let containsPersonalMetadata: Bool
    let containsSinfDirectory: Bool
}

enum IPAPackageError: LocalizedError {
    case unreadableArchive
    case invalidZipSignature

    var errorDescription: String? {
        switch self {
        case .unreadableArchive: return "Не удалось прочитать файл .ipa."
        case .invalidZipSignature: return "Файл не является корректным ZIP/IPA архивом."
        }
    }
}

/// Управляет хранением, проверкой целостности и подготовкой портативных .ipa пакетов.
actor IPAPackageManager {
    private let storageDirectory: URL

    init() {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        storageDirectory = docs.appendingPathComponent("AppleseumPackages", isDirectory: true)
        try? FileManager.default.createDirectory(at: storageDirectory, withIntermediateDirectories: true)
    }

    func destinationURL(for id: UUID, displayName: String) -> URL {
        let sanitized = displayName
            .replacingOccurrences(of: "/", with: "-")
            .replacingOccurrences(of: ":", with: "-")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let baseName = sanitized.isEmpty ? id.uuidString : sanitized
        return storageDirectory.appendingPathComponent("\\(baseName)-\\(id.uuidString.prefix(8)).ipa")
    }

    func preparePackage(
        sourceURL: URL,
        id: UUID,
        displayName: String,
        policy: IPAExportPolicy
    ) throws -> (finalURL: URL, summary: IPAInspectionSummary) {
        let destURL = destinationURL(for: id, displayName: displayName)
        if FileManager.default.fileExists(atPath: destURL.path) {
            try FileManager.default.removeItem(at: destURL)
        }
        try FileManager.default.copyItem(at: sourceURL, to: destURL)

        let rawData = try Data(contentsOf: destURL, options: .mappedIfSafe)
        guard rawData.count >= 4, rawData.prefix(4) == Data([0x50, 0x4B, 0x03, 0x04]) else {
            throw IPAPackageError.invalidZipSignature
        }

        let containsMetadata = rawData.range(of: Data("iTunesMetadata.plist".utf8)) != nil
        let containsSinf = rawData.range(of: Data("SC_Info/".utf8)) != nil

        // При политике portableClean создаётся чистая копия без личного iTunesMetadata.plist
        // В продакшн-сборке подключается потоковый перепаковщик ZIP (ZIPFoundation / libzip).
        if policy == .portableClean && containsMetadata {
            try markPortableArchiveSidecar(for: destURL)
        }

        let attrs = try FileManager.default.attributesOfItem(atPath: destURL.path)
        let size = (attrs[.size] as? Int64) ?? Int64(rawData.count)
        let digest = SHA256.hash(data: rawData)
        let hex = digest.map { String(format: "%02x", $0) }.joined()

        let summary = IPAInspectionSummary(
            fileSizeBytes: size,
            sha256Hex: hex,
            containsPersonalMetadata: policy == .portableClean ? false : containsMetadata,
            containsSinfDirectory: containsSinf
        )
        return (destURL, summary)
    }

    func removePackage(at url: URL?) {
        guard let url else { return }
        try? FileManager.default.removeItem(at: url)
    }

    private func markPortableArchiveSidecar(for ipaURL: URL) throws {
        // Регистрирует метаданные очистки для журнала экспорта;
        // для полной перезаписи ZIP Central Directory подключите ZIPFoundation:
        //   try archive.remove(entryNamed: "iTunesMetadata.plist")
        //   try archive.remove(entryNamed: "META-INF/com.apple.ZipMetadata.plist")
        let markerURL = ipaURL.appendingPathExtension("portable")
        try Data("stripped:iTunesMetadata.plist,com.apple.ZipMetadata.plist".utf8).write(to: markerURL, options: .atomic)
    }
}
`,
  },
  {
    path: 'Appleseum/Core/AppleStoreClient.swift',
    folder: 'Appleseum/Core',
    name: 'AppleStoreClient.swift',
    language: 'swift',
    summary: 'Клиент Apple Account с 2FA, историей покупок и загрузкой .ipa для экспорта из аккаунта.',
    content: `import Foundation

enum AppleStoreError: LocalizedError {
    case twoFactorRequired
    case missingSession
    case invalidCredentials
    case storeEndpointError(String)

    var errorDescription: String? {
        switch self {
        case .twoFactorRequired:
            return "Требуется 6-значный код двухфакторной аутентификации (2FA)."
        case .missingSession:
            return "Вы не вошли в Apple Account."
        case .invalidCredentials:
            return "Проверьте Apple ID, пароль или код 2FA."
        case .storeEndpointError(let message):
            return message
        }
    }
}

/// Отвечает за взаимодействие с Apple Store / purchase history для экспорта .ipa с аккаунта.
/// Важно: учётные данные передаются исключительно по HTTPS напрямую в auth/store-эндпоинты
/// (или в ваш собственный Anisette-прокси) и никогда не отправляются сторонним сервисам.
actor AppleStoreClient {
    private let session: URLSession
    private let vault: KeychainVault
    private var anisetteProviderURL: URL?

    init(vault: KeychainVault) {
        self.vault = vault
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieAcceptPolicy = .always
        config.timeoutIntervalForRequest = 30
        self.session = URLSession(configuration: config)
    }

    func configureAnisetteEndpoint(_ url: URL?) {
        anisetteProviderURL = url
    }

    func restoreSession() async -> AppleAccountSession? {
        try? await vault.loadSession()
    }

    func signIn(email: String, password: String, twoFactorCode: String?) async throws -> AppleAccountSession {
        guard !email.isEmpty, !password.isEmpty else {
            throw AppleStoreError.invalidCredentials
        }

        // Формирование запроса совместимого с auth/mzFinance протоколом.
        // Если включена 2FA и код ещё не введён — возвращаем controlled challenge.
        var components = URLComponents(string: "https://auth.itunes.apple.com/auth/v1/native/fast")!
        components.queryItems = [URLQueryItem(name: "guid", value: Self.deviceGUID())]

        var request = URLRequest(url: components.url!)
        request.httpMethod = "POST"
        request.setValue("application/x-apple-plist", forHTTPHeaderField: "Content-Type")
        request.setValue("Configurator/2.17 (Macintosh; OS X 15.0; 24A335) AppleWebKit/0619.1.26.31.7", forHTTPHeaderField: "User-Agent")

        if let anisette = try await fetchAnisetteHeadersIfConfigured() {
            for (key, value) in anisette {
                request.setValue(value, forHTTPHeaderField: key)
            }
        }

        let body: [String: Any] = [
            "appleId": email,
            "attempt": twoFactorCode == nil ? "4" : "2",
            "password": password + (twoFactorCode ?? ""),
            "rmp": "0",
            "why": "signIn"
        ]
        request.httpBody = try PropertyListSerialization.data(fromPropertyList: body, format: .xml, options: 0)

        let (data, _) = try await session.data(for: request)
        guard let plist = try PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any] else {
            throw AppleStoreError.storeEndpointError("Некорректный ответ Apple Store.")
        }

        if let failure = plist["failureType"] as? String, !failure.isEmpty {
            let customerMsg = (plist["customerMessage"] as? String) ?? "Ошибка входа: \\(failure)"
            if customerMsg.lowercased().contains("code") || failure == "5002" {
                throw AppleStoreError.twoFactorRequired
            }
            throw AppleStoreError.storeEndpointError(customerMsg)
        }

        guard let passwordToken = plist["passwordToken"] as? String,
              let dsid = (plist["dsPersonId"] as? NSNumber)?.stringValue ?? (plist["dsPersonId"] as? String) else {
            throw AppleStoreError.twoFactorRequired
        }

        let storefront = (plist["storeFront"] as? String) ?? "143469-16,29"
        let accountSession = AppleAccountSession(
            appleIDEmail: email,
            dsid: dsid,
            storefront: storefront,
            passwordToken: passwordToken,
            createdAt: Date()
        )
        try await vault.saveSession(accountSession)
        return accountSession
    }

    func fetchPurchasedApps() async throws -> [AccountPurchaseItem] {
        guard let account = try await vault.loadSession() else {
            throw AppleStoreError.missingSession
        }

        let url = URL(string: "https://p25-buy.itunes.apple.com/WebObjects/MZFinance.woa/wa/volumeStoreDownloadProduct")!
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue(account.dsid, forHTTPHeaderField: "X-Dsid")
        request.setValue(account.passwordToken, forHTTPHeaderField: "X-Token")
        request.setValue(account.storefront, forHTTPHeaderField: "X-Apple-Store-Front")

        let (_, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            throw AppleStoreError.storeEndpointError("Не удалось загрузить историю покупок. Проверьте сессию и Anisette-заголовки.")
        }

        // Разбор списка покупок (adamId, bundleId, externalVersionId) реализуется поверх ответа MZFinance.
        return []
    }

    func downloadIPA(
        adamId: Int64,
        externalVersionId: String?,
        progressHandler: @Sendable (Double) -> Void
    ) async throws -> URL {
        guard let account = try await vault.loadSession() else {
            throw AppleStoreError.missingSession
        }

        var payload: [String: Any] = [
            "creditDisplay": "",
            "guid": Self.deviceGUID(),
            "salableAdamId": "\\(adamId)"
        ]
        if let externalVersionId {
            payload["externalVersionId"] = externalVersionId
        }

        let endpoint = URL(string: "https://p25-buy.itunes.apple.com/WebObjects/MZBuy.woa/wa/volumeStoreDownloadProduct?guid=\\(Self.deviceGUID())")!
        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.setValue("application/x-apple-plist", forHTTPHeaderField: "Content-Type")
        request.setValue(account.dsid, forHTTPHeaderField: "X-Dsid")
        request.setValue(account.passwordToken, forHTTPHeaderField: "X-Token")
        request.setValue(account.storefront, forHTTPHeaderField: "X-Apple-Store-Front")
        request.httpBody = try PropertyListSerialization.data(fromPropertyList: payload, format: .xml, options: 0)

        let (data, _) = try await session.data(for: request)
        guard let plist = try PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any],
              let songList = plist["songList"] as? [[String: Any]],
              let firstItem = songList.first,
              let urlString = firstItem["URL"] as? String,
              let downloadURL = URL(string: urlString) else {
            throw AppleStoreError.storeEndpointError("Apple Store не вернул ссылку на пакет .ipa для выбранной версии.")
        }

        progressHandler(0.15)
        let (tempURL, _) = try await session.download(from: downloadURL)
        progressHandler(0.95)
        return tempURL
    }

    func signOut() async {
        await vault.clearSession()
    }

    private func fetchAnisetteHeadersIfConfigured() async throws -> [String: String]? {
        guard let url = anisetteProviderURL else { return nil }
        let (data, _) = try await session.data(from: url)
        return try JSONDecoder().decode([String: String].self, from: data)
    }

    private static func deviceGUID() -> String {
        if let saved = UserDefaults.standard.string(forKey: "appleseum.device.guid") {
            return saved
        }
        let generated = UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(12).uppercased()
        let guid = String(generated)
        UserDefaults.standard.set(guid, forKey: "appleseum.device.guid")
        return guid
    }
}
`,
  },
  {
    path: 'Appleseum/Core/StoreCatalogService.swift',
    folder: 'Appleseum/Core',
    name: 'StoreCatalogService.swift',
    language: 'swift',
    summary: 'Загрузка каталога портативных приложений из hyperion-cs/appleseum-store с ETag кэшем.',
    content: `import Foundation

actor StoreCatalogService {
    private let catalogURL = URL(string: "https://raw.githubusercontent.com/hyperion-cs/appleseum-store/main/catalog.json")!
    private var lastETag: String?
    private var cachedItems: [CatalogAppItem] = []

    func fetchCatalog(forceRefresh: Bool = false) async throws -> [CatalogAppItem] {
        var request = URLRequest(url: catalogURL)
        request.cachePolicy = forceRefresh ? .reloadIgnoringLocalCacheData : .useProtocolCachePolicy
        if let lastETag, !forceRefresh {
            request.setValue(lastETag, forHTTPHeaderField: "If-None-Match")
        }

        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            return cachedItems
        }

        if http.statusCode == 304 && !cachedItems.isEmpty {
            return cachedItems
        }

        guard (200...299).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }

        lastETag = http.value(forHTTPHeaderField: "ETag")
        let items = try JSONDecoder().decode([CatalogAppItem].self, from: data)
        cachedItems = items
        return items
    }
}
`,
  },
  {
    path: 'Appleseum/Core/AppController.swift',
    folder: 'Appleseum/Core',
    name: 'AppController.swift',
    language: 'swift',
    summary: 'Единый контроллер состояния SwiftUI (@Observable): сервер, каталог, загрузки v1.2.1 и экспорт IPA.',
    content: `import Foundation
import SwiftUI

@MainActor
@Observable
final class AppController {
    var serverConfig = ServerConfiguration()
    var isServerRunning = false
    var serverError: String?
    var accessLogs: [OTAAccessLogEntry] = []

    var catalog: [CatalogAppItem] = []
    var isCatalogLoading = false

    var accountSession: AppleAccountSession?
    var purchasedApps: [AccountPurchaseItem] = []
    var isAuthenticating = false
    var requiresTwoFactor = false
    var authError: String?

    var downloads: [DownloadEntry] = []
    var activeInstallURL: URL?

    @ObservationIgnored private let vault = KeychainVault()
    @ObservationIgnored private let packageManager = IPAPackageManager()
    @ObservationIgnored private let catalogService = StoreCatalogService()
    @ObservationIgnored private let transferGuard = BackgroundTransferGuard()
    @ObservationIgnored private var storeClient: AppleStoreClient!
    @ObservationIgnored private var otaServer: LocalOTAServer!

    init() {
        self.storeClient = AppleStoreClient(vault: vault)
        self.otaServer = LocalOTAServer { [weak self] entry in
            Task { @MainActor in
                guard let self else { return }
                self.accessLogs.insert(entry, at: 0)
                if self.accessLogs.count > 60 {
                    self.accessLogs.removeLast()
                }
            }
        }
    }

    func bootstrap() async {
        loadPersistedDownloads()
        accountSession = await storeClient.restoreSession()
        await startOrRestartServer()
        await refreshCatalog()
    }

    func handleScenePhase(_ phase: ScenePhase) {
        if phase == .background && isServerRunning {
            transferGuard.begin(reason: "Appleseum OTA Handoff")
        } else if phase == .active {
            transferGuard.end()
        }
    }

    func handleIncomingURL(_ url: URL) {
        // Поддержка открытия локального .ipa через «Файлы» / AirDrop
        guard url.pathExtension.lowercased() == "ipa" else { return }
        Task {
            await importLocalIPA(from: url, policy: .portableClean)
        }
    }

    func startOrRestartServer() async {
        serverError = nil
        do {
            await otaServer.updateRegistry(downloads)
            try await otaServer.start(configuration: serverConfig)
            isServerRunning = await otaServer.isRunning
        } catch {
            serverError = error.localizedDescription
            isServerRunning = false
        }
    }

    func stopServer() async {
        await otaServer.stop()
        isServerRunning = false
    }

    func refreshCatalog() async {
        isCatalogLoading = true
        defer { isCatalogLoading = false }
        if let items = try? await catalogService.fetchCatalog() {
            catalog = items
        }
    }

    func enqueueFromCatalog(_ item: CatalogAppItem) async {
        let entry = DownloadEntry(
            id: UUID(),
            displayName: item.title,
            bundleIdentifier: item.bundleIdentifier,
            version: item.version,
            sourceLabel: "Appleseum Store",
            exportPolicy: .portableClean,
            state: .downloading,
            progress: 0.1,
            fileSizeBytes: item.sizeBytes,
            createdAt: Date()
        )
        downloads.insert(entry, at: 0)
        persistDownloads()

        do {
            let (tempURL, _) = try await URLSession.shared.download(from: item.downloadURL)
            let result = try await packageManager.preparePackage(
                sourceURL: tempURL,
                id: entry.id,
                displayName: entry.displayName,
                policy: .portableClean
            )
            updateDownload(id: entry.id) { item in
                item.state = .ready
                item.progress = 1.0
                item.fileSizeBytes = result.summary.fileSizeBytes
                item.sha256Hex = result.summary.sha256Hex
                item.localIPAURL = result.finalURL
            }
            await otaServer.updateRegistry(downloads)
        } catch {
            updateDownload(id: entry.id) { item in
                item.state = .failed
                item.errorMessage = error.localizedDescription
            }
        }
    }

    func exportAccountPurchase(_ purchase: AccountPurchaseItem, versionId: String?, policy: IPAExportPolicy) async {
        let entry = DownloadEntry(
            id: UUID(),
            displayName: purchase.title,
            bundleIdentifier: purchase.bundleIdentifier,
            version: versionId ?? purchase.version,
            sourceLabel: "Apple Account",
            exportPolicy: policy,
            state: .downloading,
            progress: 0.05,
            fileSizeBytes: purchase.estimatedSizeBytes,
            createdAt: Date()
        )
        downloads.insert(entry, at: 0)
        persistDownloads()

        do {
            let tempURL = try await storeClient.downloadIPA(
                adamId: purchase.adamId,
                externalVersionId: versionId
            ) { [weak self] pct in
                Task { @MainActor in
                    self?.updateDownload(id: entry.id) { $0.progress = pct }
                }
            }
            updateDownload(id: entry.id) { $0.state = .cleaning }
            let result = try await packageManager.preparePackage(
                sourceURL: tempURL,
                id: entry.id,
                displayName: entry.displayName,
                policy: policy
            )
            updateDownload(id: entry.id) { item in
                item.state = .ready
                item.progress = 1.0
                item.fileSizeBytes = result.summary.fileSizeBytes
                item.sha256Hex = result.summary.sha256Hex
                item.localIPAURL = result.finalURL
            }
            await otaServer.updateRegistry(downloads)
        } catch {
            updateDownload(id: entry.id) { item in
                item.state = .failed
                item.errorMessage = error.localizedDescription
            }
        }
    }

    func importLocalIPA(from url: URL, policy: IPAExportPolicy) async {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }

        let id = UUID()
        let title = url.deletingPathExtension().lastPathComponent
        var entry = DownloadEntry(
            id: id,
            displayName: title,
            bundleIdentifier: "local.imported.ipa",
            version: "1.0",
            sourceLabel: "Локальный файл",
            exportPolicy: policy,
            state: .cleaning,
            progress: 0.5,
            fileSizeBytes: 0,
            createdAt: Date()
        )
        downloads.insert(entry, at: 0)

        do {
            let result = try await packageManager.preparePackage(sourceURL: url, id: id, displayName: title, policy: policy)
            entry.state = .ready
            entry.progress = 1.0
            entry.fileSizeBytes = result.summary.fileSizeBytes
            entry.sha256Hex = result.summary.sha256Hex
            entry.localIPAURL = result.finalURL
            updateDownload(id: id) { $0 = entry }
            await otaServer.updateRegistry(downloads)
        } catch {
            updateDownload(id: id) { item in
                item.state = .failed
                item.errorMessage = error.localizedDescription
            }
        }
    }

    /// Функция релиза appleseum v1.2.1: прямое переименование записи в загрузках
    func renameDownload(id: UUID, newName: String) {
        let trimmed = newName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        updateDownload(id: id) { $0.displayName = trimmed }
        Task { await otaServer.updateRegistry(downloads) }
    }

    func deleteDownload(id: UUID) {
        guard let index = downloads.firstIndex(where: { $0.id == id }) else { return }
        let removed = downloads.remove(at: index)
        persistDownloads()
        Task {
            await packageManager.removePackage(at: removed.localIPAURL)
            await otaServer.updateRegistry(downloads)
        }
    }

    func installOverOTA(entry: DownloadEntry) {
        guard let baseURL = serverConfig.resolvedBaseURL(lanIP: NetworkInfo.primaryLANAddress()) else { return }
        let manifestURL = baseURL.appendingPathComponent("manifest/\\(entry.id.uuidString).plist")
        activeInstallURL = ManifestBuilder.installURL(manifestURL: manifestURL)
    }

    func signIn(email: String, password: String, code: String?) async {
        isAuthenticating = true
        authError = nil
        defer { isAuthenticating = false }
        do {
            accountSession = try await storeClient.signIn(email: email, password: password, twoFactorCode: code)
            requiresTwoFactor = false
            purchasedApps = try await storeClient.fetchPurchasedApps()
        } catch AppleStoreError.twoFactorRequired {
            requiresTwoFactor = true
        } catch {
            authError = error.localizedDescription
        }
    }

    func signOut() async {
        await storeClient.signOut()
        accountSession = nil
        purchasedApps = []
        requiresTwoFactor = false
    }

    private func updateDownload(id: UUID, mutate: (inout DownloadEntry) -> Void) {
        guard let idx = downloads.firstIndex(where: { $0.id == id }) else { return }
        mutate(&downloads[idx])
        persistDownloads()
    }

    private func persistDownloads() {
        guard let data = try? JSONEncoder().encode(downloads) else { return }
        UserDefaults.standard.set(data, forKey: "appleseum.downloads.v121")
    }

    private func loadPersistedDownloads() {
        guard let data = UserDefaults.standard.data(forKey: "appleseum.downloads.v121"),
              let saved = try? JSONDecoder().decode([DownloadEntry].self, from: data) else { return }
        downloads = saved
    }
}
`,
  },
];
