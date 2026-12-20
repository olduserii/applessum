import Foundation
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
        let manifestURL = baseURL.appendingPathComponent("manifest/\(entry.id.uuidString).plist")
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
