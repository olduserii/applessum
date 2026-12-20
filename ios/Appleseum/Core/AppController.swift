import Foundation
import SwiftUI

@MainActor
@Observable
final class AppController {
    var selectedStorefront: StorefrontOption = StorefrontOption.presets[0]
    var searchResults: [StoreSearchItem] = []
    var isSearching = false
    var searchError: String?

    var catalog: [CatalogAppItem] = []
    var isCatalogLoading = false

    var accountSession: AppleAccountSession?
    var emulatedGUID: String = ""
    var anisetteURL: String = ""
    var isAuthenticating = false
    var requiresTwoFactor = false
    var twoFactorHint: String?
    var authError: String?
    var authLogs: [AuthDiagnosticEntry] = []

    var defaultExportPolicy: IPAExportPolicy = .portableClean
    var archives: [IPAArchiveRecord] = []

    @ObservationIgnored private let vault = KeychainVault()
    @ObservationIgnored private let packageManager = IPAPackageManager()
    @ObservationIgnored private let catalogService = StoreCatalogService()
    @ObservationIgnored private var storeClient: AppleStoreClient!

    init() {
        self.storeClient = AppleStoreClient(vault: vault)
    }

    func bootstrap() async {
        loadPersistedArchives()
        await storeClient.setDiagnosticHandler { [weak self] message in
            Task { @MainActor in
                guard let self else { return }
                self.authLogs.insert(AuthDiagnosticEntry(timestamp: Date(), message: message), at: 0)
                if self.authLogs.count > 40 {
                    self.authLogs.removeLast()
                }
            }
        }
        emulatedGUID = await storeClient.loadGUID()
        anisetteURL = await storeClient.loadAnisetteURL()
        accountSession = await storeClient.restoreSession()
        await refreshCatalog()
    }

    func handleIncomingURL(_ url: URL) {
        guard url.pathExtension.lowercased() == "ipa" else { return }
        Task {
            await importLocalIPA(from: url, policy: defaultExportPolicy)
        }
    }

    func updateAnisetteURL(_ raw: String) {
        anisetteURL = raw
        Task { await storeClient.saveAnisetteURL(raw) }
    }

    func signIn(email: String, password: String, code: String?) async {
        isAuthenticating = true
        authError = nil
        twoFactorHint = nil
        defer { isAuthenticating = false }

        do {
            let session = try await storeClient.signIn(
                email: email,
                password: password,
                twoFactorCode: code,
                storefrontHint: selectedStorefront.storefrontHeader
            )
            accountSession = session
            requiresTwoFactor = false
        } catch AppleStoreError.twoFactorRequired(let hint) {
            requiresTwoFactor = true
            twoFactorHint = hint
        } catch {
            authError = error.localizedDescription
        }
    }

    func signOut() async {
        await storeClient.signOut()
        accountSession = nil
        requiresTwoFactor = false
        twoFactorHint = nil
        authError = nil
    }

    func searchAppStore(query: String) async {
        isSearching = true
        searchError = nil
        defer { isSearching = false }
        do {
            searchResults = try await storeClient.searchApps(
                term: query,
                countryCode: selectedStorefront.code
            )
        } catch {
            searchError = error.localizedDescription
        }
    }

    func refreshCatalog() async {
        isCatalogLoading = true
        defer { isCatalogLoading = false }
        if let items = try? await catalogService.fetchCatalog() {
            catalog = items
        }
    }

    func downloadFromAppStore(_ item: StoreSearchItem, policy: IPAExportPolicy) async {
        let record = IPAArchiveRecord(
            id: UUID(),
            displayName: item.trackName,
            bundleIdentifier: item.bundleId,
            version: item.version,
            minimumOSVersion: item.minimumOsVersion ?? "—",
            executableName: "",
            sourceLabel: "App Store (\(selectedStorefront.code))",
            exportPolicy: policy,
            state: .downloading,
            progress: 0.1,
            fileSizeBytes: Int64(item.fileSizeBytes ?? "") ?? 0,
            containsPersonalMetadata: false,
            containsSinf: false,
            createdAt: Date()
        )
        archives.insert(record, at: 0)
        persistArchives()

        do {
            let payload: StoreDownloadPayload
            do {
                payload = try await storeClient.requestDownloadPayload(adamId: item.trackId)
            } catch AppleStoreError.licenseRequired {
                if item.price == 0 {
                    try await storeClient.purchaseFreeApp(adamId: item.trackId)
                    payload = try await storeClient.requestDownloadPayload(adamId: item.trackId)
                } else {
                    throw AppleStoreError.licenseRequired
                }
            }

            updateArchive(id: record.id) { $0.progress = 0.55 }
            let tempURL = try await storeClient.downloadFile(from: payload.downloadURL)

            updateArchive(id: record.id) {
                $0.state = .processing
                $0.progress = 0.85
            }

            let processed = try await packageManager.processArchive(
                sourceURL: tempURL,
                id: record.id,
                fallbackName: item.trackName,
                policy: policy,
                injectedMetadata: policy == .preserveAccountBinding ? payload.metadataPlistData : nil,
                injectedSinfs: policy == .preserveAccountBinding ? payload.sinfs : []
            )

            updateArchive(id: record.id) { rec in
                rec.displayName = processed.info.displayName
                rec.bundleIdentifier = processed.info.bundleIdentifier
                rec.version = processed.info.version
                rec.minimumOSVersion = processed.info.minimumOSVersion
                rec.executableName = processed.info.executableName
                rec.fileSizeBytes = processed.info.fileSizeBytes
                rec.containsPersonalMetadata = processed.info.containsPersonalMetadata
                rec.containsSinf = processed.info.containsSinf
                rec.sha256Hex = processed.info.sha256Hex
                rec.localIPAURL = processed.finalURL
                rec.state = .ready
                rec.progress = 1.0
            }
        } catch {
            updateArchive(id: record.id) { rec in
                rec.state = .failed
                rec.errorMessage = error.localizedDescription
            }
        }
    }

    func enqueueFromCatalog(_ item: CatalogAppItem) async {
        let record = IPAArchiveRecord(
            id: UUID(),
            displayName: item.title,
            bundleIdentifier: item.bundleIdentifier,
            version: item.version,
            minimumOSVersion: item.minIOSVersion,
            executableName: "",
            sourceLabel: "Appleseum Store",
            exportPolicy: .portableClean,
            state: .downloading,
            progress: 0.15,
            fileSizeBytes: item.sizeBytes,
            containsPersonalMetadata: false,
            containsSinf: false,
            createdAt: Date()
        )
        archives.insert(record, at: 0)
        persistArchives()

        do {
            let (tempURL, _) = try await URLSession.shared.download(from: item.downloadURL)
            updateArchive(id: record.id) { $0.state = .processing; $0.progress = 0.8 }
            let processed = try await packageManager.processArchive(
                sourceURL: tempURL,
                id: record.id,
                fallbackName: item.title,
                policy: .portableClean
            )
            updateArchive(id: record.id) { rec in
                rec.displayName = processed.info.displayName
                rec.bundleIdentifier = processed.info.bundleIdentifier
                rec.version = processed.info.version
                rec.minimumOSVersion = processed.info.minimumOSVersion
                rec.executableName = processed.info.executableName
                rec.fileSizeBytes = processed.info.fileSizeBytes
                rec.containsPersonalMetadata = processed.info.containsPersonalMetadata
                rec.containsSinf = processed.info.containsSinf
                rec.sha256Hex = processed.info.sha256Hex
                rec.localIPAURL = processed.finalURL
                rec.state = .ready
                rec.progress = 1.0
            }
        } catch {
            updateArchive(id: record.id) { rec in
                rec.state = .failed
                rec.errorMessage = error.localizedDescription
            }
        }
    }

    /// Полный импорт локального .ipa: чтение реального Info.plist, проверка SC_Info и опциональная очистка iTunesMetadata.plist.
    func importLocalIPA(from url: URL, policy: IPAExportPolicy) async {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }

        let id = UUID()
        let fallbackName = url.deletingPathExtension().lastPathComponent
        let record = IPAArchiveRecord(
            id: id,
            displayName: fallbackName,
            bundleIdentifier: "Чтение Info.plist…",
            version: "—",
            minimumOSVersion: "—",
            executableName: "",
            sourceLabel: "Импорт .ipa",
            exportPolicy: policy,
            state: .processing,
            progress: 0.4,
            fileSizeBytes: 0,
            containsPersonalMetadata: false,
            containsSinf: false,
            createdAt: Date()
        )
        archives.insert(record, at: 0)
        persistArchives()

        do {
            let processed = try await packageManager.processArchive(
                sourceURL: url,
                id: id,
                fallbackName: fallbackName,
                policy: policy
            )
            updateArchive(id: id) { rec in
                rec.displayName = processed.info.displayName
                rec.bundleIdentifier = processed.info.bundleIdentifier
                rec.version = processed.info.version
                rec.minimumOSVersion = processed.info.minimumOSVersion
                rec.executableName = processed.info.executableName
                rec.fileSizeBytes = processed.info.fileSizeBytes
                rec.containsPersonalMetadata = processed.info.containsPersonalMetadata
                rec.containsSinf = processed.info.containsSinf
                rec.sha256Hex = processed.info.sha256Hex
                rec.localIPAURL = processed.finalURL
                rec.state = .ready
                rec.progress = 1.0
            }
        } catch {
            updateArchive(id: id) { rec in
                rec.state = .failed
                rec.errorMessage = error.localizedDescription
            }
        }
    }

    func stripMetadata(for id: UUID) async {
        guard let target = archives.first(where: { $0.id == id }),
              let url = target.localIPAURL else { return }
        do {
            let updated = try await packageManager.stripPersonalMetadata(at: url)
            updateArchive(id: id) { rec in
                rec.exportPolicy = .portableClean
                rec.containsPersonalMetadata = false
                rec.fileSizeBytes = updated.fileSizeBytes
                rec.sha256Hex = updated.sha256Hex
            }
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
        guard let index = archives.firstIndex(where: { $0.id == id }) else { return }
        let removed = archives.remove(at: index)
        persistArchives()
        Task { await packageManager.removePackage(at: removed.localIPAURL) }
    }

    private func updateArchive(id: UUID, mutate: (inout IPAArchiveRecord) -> Void) {
        guard let idx = archives.firstIndex(where: { $0.id == id }) else { return }
        mutate(&archives[idx])
        persistArchives()
    }

    private func persistArchives() {
        guard let data = try? JSONEncoder().encode(archives) else { return }
        UserDefaults.standard.set(data, forKey: "appleseum.archives.v2")
    }

    private func loadPersistedArchives() {
        guard let data = UserDefaults.standard.data(forKey: "appleseum.archives.v2"),
              let saved = try? JSONDecoder().decode([IPAArchiveRecord].self, from: data) else { return }
        archives = saved
    }
}
