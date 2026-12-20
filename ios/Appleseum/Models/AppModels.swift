import Foundation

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
            return "Удаляет iTunesMetadata.plist и ZipMetadata.plist из архива."
        case .preserveAccountBinding:
            return "Сохраняет метаданные и внедряет SC_Info/*.sinf для вашего аккаунта."
        }
    }
}

struct StorefrontOption: Identifiable, Hashable, Sendable {
    let code: String
    let name: String
    let storefrontHeader: String
    var id: String { code }

    static let presets: [StorefrontOption] = [
        .init(code: "RU", name: "Россия (RU)", storefrontHeader: "143469-16,29"),
        .init(code: "US", name: "США (US)", storefrontHeader: "143441-1,29"),
        .init(code: "KZ", name: "Казахстан (KZ)", storefrontHeader: "143517-16,29"),
        .init(code: "TR", name: "Турция (TR)", storefrontHeader: "143480-19,29"),
        .init(code: "GB", name: "Великобритания (GB)", storefrontHeader: "143444-2,29"),
        .init(code: "DE", name: "Германия (DE)", storefrontHeader: "143443-4,29"),
        .init(code: "NL", name: "Нидерланды (NL)", storefrontHeader: "143452-9,29"),
        .init(code: "JP", name: "Япония (JP)", storefrontHeader: "143462-9,29"),
    ]
}

struct SerializedCookie: Codable, Sendable {
    let name: String
    let value: String
    let domain: String
    let path: String
    let expiresDate: Date?
    let isSecure: Bool

    init?(cookie: HTTPCookie) {
        self.name = cookie.name
        self.value = cookie.value
        self.domain = cookie.domain
        self.path = cookie.path
        self.expiresDate = cookie.expiresDate
        self.isSecure = cookie.isSecure
    }

    func toHTTPCookie() -> HTTPCookie? {
        var props: [HTTPCookiePropertyKey: Any] = [
            .name: name,
            .value: value,
            .domain: domain,
            .path: path,
            .secure: isSecure ? "TRUE" : "FALSE",
        ]
        if let expiresDate {
            props[.expires] = expiresDate
        }
        return HTTPCookie(properties: props)
    }
}

struct AppleAccountSession: Codable, Sendable {
    let appleIDEmail: String
    let accountName: String
    let dsid: String
    let storefront: String
    let passwordToken: String
    let podHost: String
    let authEndpointUsed: String
    let guid: String
    let cookies: [SerializedCookie]
    let createdAt: Date
}

enum PackageState: String, Codable, Sendable {
    case downloading
    case processing
    case ready
    case failed
}

struct IPAArchiveRecord: Identifiable, Codable, Equatable, Sendable {
    let id: UUID
    /// Функция appleseum v1.2.1: редактируемое название записи
    var displayName: String
    var bundleIdentifier: String
    var version: String
    var minimumOSVersion: String
    var executableName: String
    let sourceLabel: String
    var exportPolicy: IPAExportPolicy
    var state: PackageState
    var progress: Double
    var fileSizeBytes: Int64
    var containsPersonalMetadata: Bool
    var containsSinf: Bool
    var localIPAURL: URL?
    var sha256Hex: String?
    var errorMessage: String?
    let createdAt: Date

    var formattedSize: String {
        guard fileSizeBytes > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: fileSizeBytes, countStyle: .file)
    }
}

struct StoreSearchItem: Identifiable, Codable, Hashable, Sendable {
    let trackId: Int64
    let trackName: String
    let bundleId: String
    let sellerName: String
    let version: String
    let price: Double
    let formattedPrice: String?
    let fileSizeBytes: String?
    let minimumOsVersion: String?
    let artworkUrl100: String?

    var id: Int64 { trackId }

    var sizeDisplay: String {
        guard let str = fileSizeBytes, let bytes = Int64(str), bytes > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file)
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

struct AuthDiagnosticEntry: Identifiable, Sendable {
    let id = UUID()
    let timestamp: Date
    let message: String
}

struct StoreDownloadPayload: @unchecked Sendable {
    let downloadURL: URL
    let metadataPlistData: Data?
    let sinfs: [(id: Int, data: Data)]
}
