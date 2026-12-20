import Foundation
import SwiftUI

@MainActor
@Observable
final class AppController {
    var account: AppleAccountInfo?
    var isAuthenticating = false
    var requiresTwoFactor = false
    var authError: String?
    var authErrorCode: String?

    var purchases: [AccountPurchase] = []
    var isPurchasesLoading = false
    var purchasesError: String?

    var storeApps: [StoreCatalogApp] = []
    var isStoreLoading = false
    var storeError: String?

    var archives: [IPAArchiveRecord] = []

    @ObservationIgnored private let vault = KeychainVault()
    @ObservationIgnored private let dataDir: URL
    @ObservationIgnored private let ipaDir: URL
    @ObservationIgnored private let storeCacheDir: URL

    init() {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        self.dataDir = appSupport.appendingPathComponent("AppleseumEngine", isDirectory: true)
        self.storeCacheDir = appSupport.appendingPathComponent("StoreCache", isDirectory: true)
        self.ipaDir = docs.appendingPathComponent("AppleseumIPA", isDirectory: true)
        try? FileManager.default.createDirectory(at: dataDir, withIntermediateDirectories: true)
        try? FileManager.default.createDirectory(at: storeCacheDir, withIntermediateDirectories: true)
        try? FileManager.default.createDirectory(at: ipaDir, withIntermediateDirectories: true)
    }

    func bootstrap() async {
        loadPersistedArchives()
        do {
            try await AppleseumCoreBridge.initialize(dataDir: dataDir.path)
            if let saved = await vault.loadSessionJSON() {
                account = try? await AppleseumCoreBridge.restoreSession(sessionJSON: saved)
            }
        } catch {
            authError = error.localizedDescription
        }
        await refreshStoreIndex()
        if account != nil {
            await refreshPurchases()
        }
    }

    func handleIncomingURL(_ url: URL) {
        guard url.pathExtension.lowercased() == "ipa" else { return }
        Task { await importLocalIPA(from: url, cleanMetadata: false) }
    }

    func signIn(email: String, password: String, code: String) async {
        isAuthenticating = true
        authError = nil
        authErrorCode = nil
        defer { isAuthenticating = false }

        do {
            let result = try await AppleseumCoreBridge.signIn(email: email, password: password, code: code)
            await vault.saveSessionJSON(result.sessionJSON)
            account = result.account
            requiresTwoFactor = false
            await refreshPurchases()
        } catch let err as EngineCallError {
            if err.code == "two_factor_required" {
                requiresTwoFactor = true
            }
            authErrorCode = err.code
            authError = err.localizedDescription
        } catch {
            authError = error.localizedDescription
        }
    }

    func signOut() async {
        await AppleseumCoreBridge.signOut()
        await vault.clearSession()
        account = nil
        purchases = []
        requiresTwoFactor = false
        authError = nil
    }

    /// Загружает ВСЕ покупки аккаунта (включая удалённые из App Store) через ph2.itunes.apple.com.
    func refreshPurchases() async {
        guard account != nil else { return }
        isPurchasesLoading = true
        purchasesError = nil
        defer { isPurchasesLoading = false }
        do {
            purchases = try await AppleseumCoreBridge.listCatalog()
        } catch {
            purchasesError = error.localizedDescription
        }
    }

    /// Загружает реальный индекс hyperion-cs/appleseum-store (index.v2.zip -> index.v2.yaml).
    func refreshStoreIndex() async {
        isStoreLoading = true
        storeError = nil
        defer { isStoreLoading = false }
        do {
            storeApps = try await AppleseumCoreBridge.fetchStoreIndex(cacheDir: storeCacheDir.path)
        } catch {
            storeError = error.localizedDescription
        }
    }

    func listVersions(appId: Int64) async throws -> VersionListResult {
        try await AppleseumCoreBridge.listVersions(appId: appId)
    }

    func downloadPurchase(_ app: AccountPurchase, versionId: String = "") async {
        let id = UUID()
        let safeName = sanitizeFilename(app.name)
        let outURL = ipaDir.appendingPathComponent("\(safeName)-\(app.id)-\(id.uuidString.prefix(6)).ipa")

        let record = IPAArchiveRecord(
            id: id,
            displayName: app.name,
            bundleId: "Загрузка…",
            version: versionId.isEmpty ? "latest" : versionId,
            build: "",
            minimumOs: "—",
            sourceLabel: app.delisted ? "Покупки (удалено)" : "Покупки Apple",
            state: .downloading,
            fileSizeBytes: app.size ?? 0,
            sha256: nil,
            metadataPrivacy: "—",
            portableManifest: "absent",
            sinfCount: 0,
            cryptId: 0,
            localIPAURL: nil,
            errorMessage: nil,
            createdAt: Date()
        )
        archives.insert(record, at: 0)
        persistArchives()

        do {
            let finalPath = try await AppleseumCoreBridge.downloadIPA(
                appId: app.id,
                versionId: versionId,
                outPath: outURL.path
            )
            let details = try await AppleseumCoreBridge.inspectIPA(path: finalPath)
            applyDetails(details, to: id, url: URL(fileURLWithPath: finalPath))
        } catch {
            updateArchive(id: id) {
                $0.state = .failed
                $0.errorMessage = error.localizedDescription
            }
        }
    }

    func downloadFromStore(_ app: StoreCatalogApp) async {
        guard let url = URL(string: app.downloadUrl), !app.downloadUrl.isEmpty else { return }
        let id = UUID()
        let destURL = ipaDir.appendingPathComponent("\(sanitizeFilename(app.name))-\(app.version)-\(id.uuidString.prefix(6)).ipa")

        let record = IPAArchiveRecord(
            id: id,
            displayName: app.name,
            bundleId: app.bundleId,
            version: app.version,
            build: app.build,
            minimumOs: app.minOs,
            sourceLabel: "Appleseum Store",
            state: .downloading,
            fileSizeBytes: Int64(app.sizeBytes),
            sha256: app.sha256,
            metadataPrivacy: "clean",
            portableManifest: "valid",
            sinfCount: 0,
            cryptId: 0,
            localIPAURL: nil,
            errorMessage: nil,
            createdAt: Date()
        )
        archives.insert(record, at: 0)
        persistArchives()

        do {
            let (tempURL, response) = try await URLSession.shared.download(from: url)
            guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
                throw EngineCallError(code: "http_error", message: "Не удалось скачать файл с GitHub Releases.")
            }
            if FileManager.default.fileExists(atPath: destURL.path) {
                try FileManager.default.removeItem(at: destURL)
            }
            try FileManager.default.moveItem(at: tempURL, to: destURL)
            let details = try await AppleseumCoreBridge.inspectIPA(path: destURL.path)
            applyDetails(details, to: id, url: destURL)
        } catch {
            updateArchive(id: id) {
                $0.state = .failed
                $0.errorMessage = error.localizedDescription
            }
        }
    }

    func importLocalIPA(from url: URL, cleanMetadata: Bool) async {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }

        let id = UUID()
        let fallback = url.deletingPathExtension().lastPathComponent
        let destURL = ipaDir.appendingPathComponent("\(sanitizeFilename(fallback))-\(id.uuidString.prefix(6)).ipa")

        let record = IPAArchiveRecord(
            id: id,
            displayName: fallback,
            bundleId: "Проверка архива…",
            version: "—",
            build: "",
            minimumOs: "—",
            sourceLabel: "Импорт .ipa",
            state: .processing,
            fileSizeBytes: 0,
            sha256: nil,
            metadataPrivacy: "—",
            portableManifest: "absent",
            sinfCount: 0,
            cryptId: 0,
            localIPAURL: nil,
            errorMessage: nil,
            createdAt: Date()
        )
        archives.insert(record, at: 0)
        persistArchives()

        do {
            if FileManager.default.fileExists(atPath: destURL.path) {
                try FileManager.default.removeItem(at: destURL)
            }
            try FileManager.default.copyItem(at: url, to: destURL)
            let details: IPADetails
            if cleanMetadata {
                details = try await AppleseumCoreBridge.unbindIPA(srcPath: destURL.path, dstPath: destURL.path)
            } else {
                details = try await AppleseumCoreBridge.inspectIPA(path: destURL.path)
            }
            applyDetails(details, to: id, url: destURL)
        } catch {
            updateArchive(id: id) {
                $0.state = .failed
                $0.errorMessage = error.localizedDescription
            }
        }
    }

    func cleanMetadata(for id: UUID) async {
        guard let target = archives.first(where: { $0.id == id }),
              let url = target.localIPAURL else { return }
        do {
            let details = try await AppleseumCoreBridge.unbindIPA(srcPath: url.path, dstPath: url.path)
            applyDetails(details, to: id, url: url)
        } catch {
            updateArchive(id: id) { $0.errorMessage = error.localizedDescription }
        }
    }

    /// Функция релиза appleseum v1.2.1: прямое переименование записи
    func renameArchive(id: UUID, newName: String) {
        let trimmed = newName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        updateArchive(id: id) { $0.displayName = trimmed }
    }

    func deleteArchive(id: UUID) {
        guard let idx = archives.firstIndex(where: { $0.id == id }) else { return }
        let removed = archives.remove(at: idx)
        persistArchives()
        if let url = removed.localIPAURL {
            try? FileManager.default.removeItem(at: url)
        }
    }

    private func applyDetails(_ details: IPADetails, to id: UUID, url: URL) {
        updateArchive(id: id) { rec in
            rec.displayName = details.displayName
            rec.bundleId = details.bundleId
            rec.version = details.version
            rec.build = details.build
            rec.minimumOs = details.minimumOs
            rec.fileSizeBytes = details.sizeBytes
            rec.sha256 = details.sha256
            rec.metadataPrivacy = details.metadataPrivacy
            rec.portableManifest = details.portableManifest
            rec.sinfCount = details.sinfCount
            rec.cryptId = details.cryptId
            rec.localIPAURL = url
            rec.state = .ready
            rec.errorMessage = nil
        }
    }

    private func updateArchive(id: UUID, mutate: (inout IPAArchiveRecord) -> Void) {
        guard let idx = archives.firstIndex(where: { $0.id == id }) else { return }
        mutate(&archives[idx])
        persistArchives()
    }

    private func sanitizeFilename(_ raw: String) -> String {
        let cleaned = raw
            .replacingOccurrences(of: "/", with: "-")
            .replacingOccurrences(of: ":", with: "-")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return cleaned.isEmpty ? "app" : cleaned
    }

    private func persistArchives() {
        guard let data = try? JSONEncoder().encode(archives) else { return }
        UserDefaults.standard.set(data, forKey: "appleseum.archives.v3")
    }

    private func loadPersistedArchives() {
        guard let data = UserDefaults.standard.data(forKey: "appleseum.archives.v3"),
              let saved = try? JSONDecoder().decode([IPAArchiveRecord].self, from: data) else { return }
        archives = saved
    }
}
