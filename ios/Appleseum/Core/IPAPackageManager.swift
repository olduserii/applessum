import Foundation
import CryptoKit
import ZIPFoundation

struct IPAMetadataInfo: Sendable {
    let displayName: String
    let bundleIdentifier: String
    let version: String
    let minimumOSVersion: String
    let executableName: String
    let fileSizeBytes: Int64
    let sha256Hex: String
    let containsPersonalMetadata: Bool
    let containsSinf: Bool
}

enum IPAPackageError: LocalizedError {
    case unreadableArchive
    case invalidZipArchive
    case missingAppBundle

    var errorDescription: String? {
        switch self {
        case .unreadableArchive: return "Не удалось открыть файл .ipa."
        case .invalidZipArchive: return "Файл не является корректным ZIP/IPA архивом."
        case .missingAppBundle: return "Внутри архива не найдена папка Payload/*.app/Info.plist."
        }
    }
}

/// Полноценный менеджер .ipa на базе ZIPFoundation:
/// - Чтение реального Payload/<App>.app/Info.plist
/// - Инъекция SC_Info/*.sinf (replicateSinf) и iTunesMetadata.plist при экспорте с аккаунта
/// - Настоящее удаление iTunesMetadata.plist и ZipMetadata.plist для портативного архива
actor IPAPackageManager {
    private let storageDirectory: URL

    init() {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        storageDirectory = docs.appendingPathComponent("AppleseumIPA", isDirectory: true)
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

    func processArchive(
        sourceURL: URL,
        id: UUID,
        fallbackName: String,
        policy: IPAExportPolicy,
        injectedMetadata: Data? = nil,
        injectedSinfs: [(id: Int, data: Data)] = []
    ) throws -> (finalURL: URL, info: IPAMetadataInfo) {
        let destURL = destinationURL(for: id, displayName: fallbackName)
        if FileManager.default.fileExists(atPath: destURL.path) {
            try FileManager.default.removeItem(at: destURL)
        }
        try FileManager.default.copyItem(at: sourceURL, to: destURL)

        let archive: Archive
        do {
            archive = try Archive(url: destURL, accessMode: .update)
        } catch {
            throw IPAPackageError.invalidZipArchive
        }

        // 1. Поиск Payload/<App>.app/Info.plist
        guard let infoEntry = archive.first(where: { entry in
            let parts = entry.path.split(separator: "/")
            return parts.count == 3 && parts[0] == "Payload" && parts[1].hasSuffix(".app") && parts[2] == "Info.plist"
        }) else {
            throw IPAPackageError.missingAppBundle
        }

        let appDir = infoEntry.path.replacingOccurrences(of: "/Info.plist", with: "")
        let infoData = try extractData(from: infoEntry, in: archive)
        let infoPlist = (try? PropertyListSerialization.propertyList(from: infoData, options: [], format: nil)) as? [String: Any] ?? [:]

        let displayName = (infoPlist["CFBundleDisplayName"] as? String)
            ?? (infoPlist["CFBundleName"] as? String)
            ?? fallbackName
        let bundleId = (infoPlist["CFBundleIdentifier"] as? String) ?? "unknown.bundle"
        let version = (infoPlist["CFBundleShortVersionString"] as? String)
            ?? (infoPlist["CFBundleVersion"] as? String)
            ?? "1.0"
        let minOS = (infoPlist["MinimumOSVersion"] as? String) ?? "—"
        let executable = (infoPlist["CFBundleExecutable"] as? String) ?? ""

        // 2. Политика метаданных и sinfs
        if policy == .portableClean {
            // Реальное удаление личных метаданных из ZIP архива
            for entryPath in ["iTunesMetadata.plist", "META-INF/com.apple.ZipMetadata.plist"] {
                if let entry = archive[entryPath] {
                    try archive.remove(entry)
                }
            }
        } else {
            if let injectedMetadata {
                if let existing = archive["iTunesMetadata.plist"] {
                    try archive.remove(existing)
                }
                try addEntry(path: "iTunesMetadata.plist", data: injectedMetadata, to: archive)
            }

            if !injectedSinfs.isEmpty {
                try replicateSinfs(injectedSinfs, appDir: appDir, executableName: executable, in: archive)
            }
        }

        let hasPersonalMetadata = archive["iTunesMetadata.plist"] != nil
        let hasSinf = archive.contains(where: { $0.path.contains("/SC_Info/") && $0.path.hasSuffix(".sinf") })

        let attrs = try FileManager.default.attributesOfItem(atPath: destURL.path)
        let size = (attrs[.size] as? Int64) ?? 0
        let sha256 = try computeSHA256(of: destURL)

        return (
            destURL,
            IPAMetadataInfo(
                displayName: displayName,
                bundleIdentifier: bundleId,
                version: version,
                minimumOSVersion: minOS,
                executableName: executable,
                fileSizeBytes: size,
                sha256Hex: sha256,
                containsPersonalMetadata: hasPersonalMetadata,
                containsSinf: hasSinf
            )
        )
    }

    /// Очистка уже импортированного .ipa от iTunesMetadata.plist и ZipMetadata.plist.
    func stripPersonalMetadata(at url: URL) throws -> (fileSizeBytes: Int64, sha256Hex: String) {
        let archive = try Archive(url: url, accessMode: .update)
        for entryPath in ["iTunesMetadata.plist", "META-INF/com.apple.ZipMetadata.plist"] {
            if let entry = archive[entryPath] {
                try archive.remove(entry)
            }
        }
        let attrs = try FileManager.default.attributesOfItem(atPath: url.path)
        let size = (attrs[.size] as? Int64) ?? 0
        let sha = try computeSHA256(of: url)
        return (size, sha)
    }

    func removePackage(at url: URL?) {
        guard let url else { return }
        try? FileManager.default.removeItem(at: url)
    }

    // MARK: - replicateSinf (аналог ipatool / appleseum)

    private func replicateSinfs(
        _ sinfs: [(id: Int, data: Data)],
        appDir: String,
        executableName: String,
        in archive: Archive
    ) throws {
        var sinfPaths: [String] = []
        let manifestPath = "\(appDir)/SC_Info/Manifest.plist"
        if let manifestEntry = archive[manifestPath],
           let manifestData = try? extractData(from: manifestEntry, in: archive),
           let manifest = try? PropertyListSerialization.propertyList(from: manifestData, options: [], format: nil) as? [String: Any],
           let paths = manifest["SinfPaths"] as? [String] {
            sinfPaths = paths
        }

        if sinfPaths.isEmpty && !executableName.isEmpty {
            sinfPaths = ["SC_Info/\(executableName).sinf"]
        }

        for (index, relativePath) in sinfPaths.enumerated() {
            guard index < sinfs.count else { break }
            let targetPath = "\(appDir)/\(relativePath)"
            if let existing = archive[targetPath] {
                try archive.remove(existing)
            }
            try addEntry(path: targetPath, data: sinfs[index].data, to: archive)
        }
    }

    private func extractData(from entry: Entry, in archive: Archive) throws -> Data {
        var buffer = Data()
        _ = try archive.extract(entry) { chunk in
            buffer.append(chunk)
        }
        return buffer
    }

    private func addEntry(path: String, data: Data, to archive: Archive) throws {
        try archive.addEntry(with: path, type: .file, uncompressedSize: Int64(data.count), compressionMethod: .deflate) { position, size in
            let start = Int(position)
            let end = min(start + size, data.count)
            return data.subdata(in: start..<end)
        }
    }

    private func computeSHA256(of url: URL) throws -> String {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        var hasher = SHA256()
        while let chunk = try handle.read(upToCount: 1024 * 1024), !chunk.isEmpty {
            hasher.update(data: chunk)
        }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }
}
