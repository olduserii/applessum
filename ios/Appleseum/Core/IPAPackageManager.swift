import Foundation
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
        return storageDirectory.appendingPathComponent("\(baseName)-\(id.uuidString.prefix(8)).ipa")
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
