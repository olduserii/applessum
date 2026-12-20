export interface SwiftProjectFile {
  path: string;
  folder: string;
  name: string;
  language: 'swift' | 'xml' | 'yaml' | 'markdown' | 'go' | 'c';
  summary: string;
  content: string;
}

export const SWIFT_CORE_FILES: SwiftProjectFile[] = [
  {
    path: 'project.yml',
    folder: 'Корень проекта',
    name: 'project.yml',
    language: 'yaml',
    summary: 'XcodeGen-конфигурация, линкует реальную статическую библиотеку libappleseum.a из hyperion-cs/appleseum v1.2.1 (applekit).',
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
          - "Bridge/*.h"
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
        CURRENT_PROJECT_VERSION: "2703"
        TARGETED_DEVICE_FAMILY: "1,2"
        SUPPORTS_XR_DESIGNED_FOR_IPHONE_IPAD: YES
        SWIFT_OBJC_BRIDGING_HEADER: Appleseum/Bridge/Appleseum-Bridging-Header.h
        HEADER_SEARCH_PATHS:
          - "$(inherited)"
          - "$(SRCROOT)/Appleseum/Bridge"
        LIBRARY_SEARCH_PATHS:
          - "$(inherited)"
          - "$(SRCROOT)/Vendor"
        OTHER_LDFLAGS:
          - "$(inherited)"
          - "-lappleseum"
          - "-lresolv"
          - "-framework"
          - "CoreFoundation"
          - "-framework"
          - "Security"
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
    summary: 'Описание настоящего 1-в-1 порта через c-archive движок hyperion-cs/appleseum v1.2.1.',
    content: `# Appleseum iOS — настоящий движок hyperion-cs/appleseum v1.2.1

Это нативное SwiftUI-приложение **линкует настоящий, неизменённый Go-движок \`applekit\` и \`applekit/ipa\`** из \`hyperion-cs/appleseum\` (тег \`appleseum-v1.2.1\`) через \`go build -buildmode=c-archive\` (\`libappleseum.a\`) прямо внутри GitHub Actions на \`macos-latest\`.

## Что именно работает 1-в-1

- **Вход Apple Account**: настоящий GrandSlam SRP-6a 2048-bit + IDMS/ADI provisioning + uTLS Configurator + 2FA (\`applekit.Authenticator.SignIn\`), сохранение устройства в \`apple-device.json\` и сессии в Keychain.
- **Список всех покупок и удалённых приложений**: настоящий \`client.Catalog\` (\`ph2.itunes.apple.com/settings\` + \`ph2.itunes.apple.com/purchaseHistory\` + проверка платформы + отметка \`delisted: true\`), плюс выбор прошлых версий (\`client.Versions\`).
- **Настоящий каталог Appleseum Store**: загрузка \`https://github.com/hyperion-cs/appleseum-store/releases/latest/download/index.v2.zip\`, разбор \`index.v2.yaml\`, все категории, версии и прямые ссылки на релизные \`.ipa\`.
- **Настоящий импорт и очистка .ipa**: \`applekit/ipa.InspectDetails\` (чтение \`Info.plist\`, \`MetadataPrivacy\`, \`PortableManifest\`, \`Sinfs\`, \`CryptId\`, SHA-256) и \`applekit/ipa.RepackIpa\` (\`CleanMetadata: true, NormalizeZip: true\`), переименование записей (v1.2.1), экспорт через \`ShareLink\`.

Локальный сервер и \`itms-services://\` полностью убраны.
`,
  },
  {
    path: 'Appleseum/AppleseumApp.swift',
    folder: 'Appleseum',
    name: 'AppleseumApp.swift',
    language: 'swift',
    summary: 'Точка входа SwiftUI с поддержкой прямого импорта .ipa из «Файлов» и AirDrop.',
    content: `import SwiftUI

@main
struct AppleseumApp: App {
    @State private var controller = AppController()

    var body: some Scene {
        WindowGroup {
            RootTabView(controller: controller)
                .task {
                    await controller.bootstrap()
                }
                .onOpenURL { url in
                    controller.handleIncomingURL(url)
                }
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Models/AppModels.swift',
    folder: 'Appleseum/Models',
    name: 'AppModels.swift',
    language: 'swift',
    summary: 'Модели, точно соответствующие JSON-ответам реального Go-движка applekit и appleseum-store v2.',
    content: `import Foundation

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
    var id: String { "\\(bundleId)@\\(version)#\\(build)" }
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
`,
  },
  {
    path: 'Appleseum/Core/KeychainVault.swift',
    folder: 'Appleseum/Core',
    name: 'KeychainVault.swift',
    language: 'swift',
    summary: 'Безопасное хранение JSON-сессии applekit (cookies + passwordToken + parameters) в iOS Keychain.',
    content: `import Foundation
import Security

actor KeychainVault {
    private let service = "io.github.hyperioncs.appleseum.core"
    private let sessionAccount = "applekit-session-json"

    func saveSessionJSON(_ json: String) {
        let data = Data(json.utf8)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: sessionAccount,
        ]
        SecItemDelete(query as CFDictionary)

        var attrs = query
        attrs[kSecValueData as String] = data
        attrs[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(attrs as CFDictionary, nil)
    }

    func loadSessionJSON() -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: sessionAccount,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else {
            return nil
        }
        return String(data: data, encoding: .utf8)
    }

    func clearSession() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: sessionAccount,
        ]
        SecItemDelete(query as CFDictionary)
    }
}
`,
  },
  {
    path: 'Appleseum/Bridge/AppleseumCoreBridge.swift',
    folder: 'Appleseum/Bridge',
    name: 'AppleseumCoreBridge.swift',
    language: 'swift',
    summary: 'Swift 6 обёртка над реальными C-функциями libappleseum.a (GrandSlam SRP-6a, 2FA, ph2.itunes, appleseum-store, applekit/ipa).',
    content: `import Foundation

struct EngineCallError: LocalizedError {
    let code: String
    let message: String

    var errorDescription: String? {
        switch code {
        case "two_factor_required":
            return "Apple запросил 6-значный код подтверждения (2FA)."
        case "credentials_rejected":
            return "Неверный Apple ID или пароль."
        case "password_rejected":
            return "Пароль отклонён Apple."
        case "verification_code_rejected":
            return "Неверный код подтверждения 2FA. Попробуйте снова."
        case "verification_expired":
            return "Время ожидания кода 2FA истекло. Начните вход заново."
        case "device_verification_required":
            return "Требуется подтверждение устройства со стороны Apple (\\(message))."
        case "denied":
            return "Доступ отклонён сервером Apple (403): \\(message)"
        case "unavailable":
            return "Сервер Apple временно недоступен: \\(message)"
        case "purchase_auth_required":
            return "Для загрузки истории покупок требуется повторный вход в аккаунт."
        default:
            return message.isEmpty ? "Ошибка движка (\\(code))." : message
        }
    }
}

/// Вызывает настоящий, неизменённый движок hyperion-cs/appleseum (v1.2.1) из libappleseum.a.
enum AppleseumCoreBridge {
    private static func consumeCString(_ ptr: UnsafeMutablePointer<CChar>?) -> String {
        guard let ptr else { return #"{"ok":false,"code":"null_response","error":"empty C response"}"# }
        defer { Appleseum_Free(ptr) }
        return String(cString: ptr)
    }

    private static func decodeRawJSON(_ json: String) throws -> [String: Any] {
        guard let data = json.data(using: .utf8),
              let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw EngineCallError(code: "decode_error", message: json)
        }
        return obj
    }

    private static func decodeResult<T: Decodable>(_ json: String, as type: T.Type) throws -> T {
        guard let data = json.data(using: .utf8) else {
            throw EngineCallError(code: "decode_error", message: "invalid UTF-8")
        }
        let env = try JSONDecoder().decode(EngineEnvelope<T>.self, from: data)
        guard env.ok else {
            throw EngineCallError(code: env.code ?? "error", message: env.error ?? "")
        }
        guard let payload = env.data else {
            throw EngineCallError(code: "missing_data", message: "Движок не вернул данные.")
        }
        return payload
    }

    private static func withMutableCString<R>(_ string: String, _ body: (UnsafeMutablePointer<CChar>?) -> R) -> R {
        let dup = strdup(string)
        defer { free(dup) }
        return body(dup)
    }

    static func initialize(dataDir: String) async throws {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(dataDir) { consumeCString(Appleseum_Init($0)) }
            let dict = try decodeRawJSON(raw)
            if (dict["ok"] as? Bool) != true {
                throw EngineCallError(
                    code: (dict["code"] as? String) ?? "init_failed",
                    message: (dict["error"] as? String) ?? ""
                )
            }
        }.value
    }

    static func signIn(email: String, password: String, code: String) async throws -> (account: AppleAccountInfo, sessionJSON: String) {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(email) { e in
                withMutableCString(password) { p in
                    withMutableCString(code) { c in
                        consumeCString(Appleseum_SignIn(e, p, c))
                    }
                }
            }
            let dict = try decodeRawJSON(raw)
            guard (dict["ok"] as? Bool) == true else {
                throw EngineCallError(
                    code: (dict["code"] as? String) ?? "error",
                    message: (dict["error"] as? String) ?? ""
                )
            }
            let accountData = try JSONSerialization.data(withJSONObject: dict["data"] ?? [:])
            let account = try JSONDecoder().decode(AppleAccountInfo.self, from: accountData)
            let sessionData = try JSONSerialization.data(withJSONObject: dict["session"] ?? [:])
            let sessionJSON = String(data: sessionData, encoding: .utf8) ?? "{}"
            return (account, sessionJSON)
        }.value
    }

    static func restoreSession(sessionJSON: String) async throws -> AppleAccountInfo {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(sessionJSON) { consumeCString(Appleseum_RestoreSession($0)) }
            return try decodeResult(raw, as: AppleAccountInfo.self)
        }.value
    }

    static func signOut() async {
        await Task.detached(priority: .utility) {
            _ = consumeCString(Appleseum_SignOut())
        }.value
    }

    static func listCatalog() async throws -> [AccountPurchase] {
        try await Task.detached(priority: .userInitiated) {
            let raw = consumeCString(Appleseum_ListCatalog())
            return try decodeResult(raw, as: [AccountPurchase].self)
        }.value
    }

    static func listVersions(appId: Int64) async throws -> VersionListResult {
        try await Task.detached(priority: .userInitiated) {
            let raw = consumeCString(Appleseum_ListVersions(appId))
            return try decodeResult(raw, as: VersionListResult.self)
        }.value
    }

    static func downloadIPA(appId: Int64, versionId: String, outPath: String) async throws -> String {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(versionId) { v in
                withMutableCString(outPath) { p in
                    consumeCString(Appleseum_DownloadIPA(appId, v, p))
                }
            }
            return try decodeResult(raw, as: String.self)
        }.value
    }

    static func inspectIPA(path: String) async throws -> IPADetails {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(path) { consumeCString(Appleseum_InspectIPA($0)) }
            return try decodeResult(raw, as: IPADetails.self)
        }.value
    }

    static func unbindIPA(srcPath: String, dstPath: String) async throws -> IPADetails {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(srcPath) { s in
                withMutableCString(dstPath) { d in
                    consumeCString(Appleseum_UnbindIPA(s, d))
                }
            }
            return try decodeResult(raw, as: IPADetails.self)
        }.value
    }

    static func fetchStoreIndex(cacheDir: String) async throws -> [StoreCatalogApp] {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(cacheDir) { consumeCString(Appleseum_FetchStoreIndex($0)) }
            return try decodeResult(raw, as: [StoreCatalogApp].self)
        }.value
    }
}
`,
  },
  {
    path: 'Appleseum/Core/AppController.swift',
    folder: 'Appleseum/Core',
    name: 'AppController.swift',
    language: 'swift',
    summary: 'Главный контроллер SwiftUI: инициализация libappleseum.a, реальный вход, список покупок/удалённых, Appleseum Store и библиотека IPA.',
    content: `import Foundation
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
        let outURL = ipaDir.appendingPathComponent("\\(safeName)-\\(app.id)-\\(id.uuidString.prefix(6)).ipa")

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
        let destURL = ipaDir.appendingPathComponent("\\(sanitizeFilename(app.name))-\\(app.version)-\\(id.uuidString.prefix(6)).ipa")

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
        let destURL = ipaDir.appendingPathComponent("\\(sanitizeFilename(fallback))-\\(id.uuidString.prefix(6)).ipa")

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
`,
  },
];
