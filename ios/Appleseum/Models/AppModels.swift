import Foundation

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
        return trimmed.isEmpty ? "" : "/\(trimmed)"
    }

    func resolvedBaseURL(lanIP: String?) -> URL? {
        switch mode {
        case .localSingleDevice:
            let scheme = useTLS ? "https" : "http"
            return URL(string: "\(scheme)://127.0.0.1:\(port)\(normalizedPrefix)")
        case .lanTwoDevices:
            let host = lanIP ?? "127.0.0.1"
            let scheme = useTLS ? "https" : "http"
            return URL(string: "\(scheme)://\(host):\(port)\(normalizedPrefix)")
        case .publicReverseProxy:
            let cleaned = publicBaseURL.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
            guard !cleaned.isEmpty else { return nil }
            return URL(string: "\(cleaned)\(normalizedPrefix)")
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
