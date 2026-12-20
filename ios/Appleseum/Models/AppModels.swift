import Foundation

struct EngineEnvelope<T: Decodable>: Decodable {
    let ok: Bool
    let code: String?
    let error: String?
    let data: T?
    let session: Data?

    enum CodingKeys: String, CodingKey {
        case ok, code, error, data, session
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.ok = try c.decode(Bool.self, forKey: .ok)
        self.code = try c.decodeIfPresent(String.self, forKey: .code)
        self.error = try c.decodeIfPresent(String.self, forKey: .error)
        self.data = try c.decodeIfPresent(T.self, forKey: .data)
        self.session = nil
    }
}

struct EmptyPayload: Decodable {}

struct AppleAccountInfo: Codable, Sendable {
    let Email: String
    let Name: String
    let StoreFront: String
    let Country: String
}

struct AccountPurchase: Identifiable, Codable, Hashable, Sendable {
    let id: Int64
    let name: String
    let purchasedAt: String
    let artworkUrl: String
    let size: Int64?
    let delisted: Bool

    var formattedSize: String {
        guard let size, size > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: size, countStyle: .file)
    }
}

struct VersionListResult: Codable, Sendable {
    let ids: [String]
    let latest: String
}

struct StoreCatalogApp: Identifiable, Codable, Hashable, Sendable {
    var id: String { "\(bundleId)@\(version)#\(build)" }
    let bundleId: String
    let name: String
    let productName: String
    let developerName: String
    let appStoreId: UInt64
    let category: String
    let version: String
    let build: String
    let minOs: String
    let sizeBytes: UInt64
    let sha256: String
    let downloadUrl: String
    let releaseId: String

    var formattedSize: String {
        guard sizeBytes > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: Int64(sizeBytes), countStyle: .file)
    }
}

struct IPADetails: Codable, Sendable {
    let bundleId: String
    let displayName: String
    let version: String
    let build: String
    let minimumOs: String
    let versionId: String
    let artistName: String
    let itemId: Int64
    let sizeBytes: Int64
    let sha256: String
    let metadataPrivacy: String
    let portableManifest: String
    let sinfCount: Int
    let cryptId: Int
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
    var bundleId: String
    var version: String
    var build: String
    var minimumOs: String
    let sourceLabel: String
    var state: PackageState
    var fileSizeBytes: Int64
    var sha256: String?
    var metadataPrivacy: String
    var portableManifest: String
    var sinfCount: Int
    var cryptId: Int
    var localIPAURL: URL?
    var errorMessage: String?
    let createdAt: Date

    var formattedSize: String {
        guard fileSizeBytes > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: fileSizeBytes, countStyle: .file)
    }
}
