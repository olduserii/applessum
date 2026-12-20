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
    summary: 'Спецификация XcodeGen с зависимостью ZIPFoundation (SPM) для реальной работы с .ipa и SC_Info/*.sinf.',
    content: `name: Appleseum
options:
  bundleIdPrefix: io.github.hyperioncs
  deploymentTarget:
    iOS: "18.0"
  createIntermediateGroups: true
  defaultConfig: Release

packages:
  ZIPFoundation:
    url: https://github.com/weichsel/ZIPFoundation.git
    from: 0.9.19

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
        CURRENT_PROJECT_VERSION: "2702"
        TARGETED_DEVICE_FAMILY: "1,2"
        SUPPORTS_XR_DESIGNED_FOR_IPHONE_IPAD: YES
    dependencies:
      - package: ZIPFoundation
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
    summary: 'Описание нативного клиента: вход в Apple Account (bag.xml + redirect-safe + 2FA), поиск/экспорт и реальный импорт .ipa.',
    content: `# Appleseum IPA (iOS) — порт авторизации и работы с IPA

Нативное приложение на **Swift 6 / SwiftUI** без локального сервера и без \`itms-services://\`: только рабочий вход в Apple Account (как в \`hyperion-cs/appleseum\` / \`ipatool\`), поиск и экспорт \`.ipa\` из App Store, каталог \`appleseum-store\` и полноценный импорт/очистка \`.ipa\` файлов через **ZIPFoundation**.

## Что исправлено во входе в Apple Account

Ранее \`auth.itunes.apple.com/auth/v1/native/fast\` без завершающего \`/\` и без обработки HTTP 302 редиректов возвращал не-plist ответ, из-за чего \`PropertyListSerialization\` выдавал ошибку \`The data couldn't be read because it isn't in the correct format.\`.

Теперь реализован полный протокол:
- Разрешение актуального \`authenticateAccount\` URL из \`https://init.itunes.apple.com/bag.xml?guid=<GUID>\` (с каскадным fallback на \`auth/v1/native/fast/\` и \`MZFinance.woa/wa/authenticate\`).
- Ручная обработка HTTP \`301 / 302 / 307 / 308\` без сброса \`POST\` в \`GET\` и с отслеживанием \`pod\` хоста (\`pXX-buy.itunes.apple.com\`).
- Сохранение эмулированного macOS \`guid\`, \`storeFront\` (\`x-set-apple-store-front\`) и сессионных cookies в Keychain.
- Корректная обработка 2FA (\`MZFinance.BadLogin.Configurator_message\`, коды \`5002 / 2034 / 2042\`, повтор с \`attempt = 2\` и 6-значным кодом).
- Подробная диагностика HTTP-ответа вместо нечитаемой ошибки парсера.
- Опциональный URL собственного Anisette v3 сервера (на случай, если Apple требует заголовки \`X-Apple-I-MD*\`).

## Реальный импорт, очистка и экспорт .ipa (ZIPFoundation)

- Чтение настоящего \`Payload/<App>.app/Info.plist\` (название, \`Bundle ID\`, версия, минимальная iOS, \`CFBundleExecutable\`).
- Проверка наличия \`iTunesMetadata.plist\`, \`META-INF/com.apple.ZipMetadata.plist\` и \`SC_Info/*.sinf\`.
- **Портативный IPA**: реальное удаление \`iTunesMetadata.plist\` и \`META-INF/com.apple.ZipMetadata.plist\` из архива через \`ZIPFoundation\`.
- **Личная копия**: инъекция \`sinfs\` (\`replicateSinf\` по \`SC_Info/Manifest.plist\`) и сохранение метаданных без парольного токена.
- Вычисление SHA-256, переименование записей (v1.2.1), экспорт через \`ShareLink\` и сохранение в «Файлы».

## Сборка

\`\`\`bash
brew install xcodegen
cd ios
xcodegen generate
open Appleseum.xcodeproj
\`\`\`

Или просто отправьте изменения в GitHub — workflow \`.github/workflows/build-ipa.yml\` сам скачает \`ZIPFoundation\`, сгенерирует проект и соберёт \`.ipa\`.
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
    summary: 'Модели: сессия Apple Account (с cookies и pod), регионы Storefront, результаты поиска и библиотека IPA.',
    content: `import Foundation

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
`,
  },
  {
    path: 'Appleseum/Core/KeychainVault.swift',
    folder: 'Appleseum/Core',
    name: 'KeychainVault.swift',
    language: 'swift',
    summary: 'Локальное хранение сессии Apple Account, cookies и стабильного macOS GUID в Keychain.',
    content: `import Foundation
import Security

enum KeychainError: LocalizedError {
    case unexpectedStatus(OSStatus)

    var errorDescription: String? {
        "Ошибка Keychain (код \\(statusDescription))."
    }

    private var statusDescription: String {
        switch self {
        case .unexpectedStatus(let code): return String(code)
        }
    }
}

/// Хранит токен сессии, cookies и сгенерированный macOS GUID исключительно в Keychain устройства.
/// Пароль пользователя в открытом виде не сохраняется никогда.
actor KeychainVault {
    private let service = "io.github.hyperioncs.appleseum.auth"
    private let sessionKey = "apple-account-session-v2"
    private let guidKey = "macos-emulated-guid"
    private let anisetteKey = "custom-anisette-url"

    func saveSession(_ session: AppleAccountSession) throws {
        let data = try JSONEncoder().encode(session)
        try write(data, account: sessionKey)
    }

    func loadSession() -> AppleAccountSession? {
        guard let data = read(account: sessionKey) else { return nil }
        return try? JSONDecoder().decode(AppleAccountSession.self, from: data)
    }

    func clearSession() {
        delete(account: sessionKey)
    }

    /// Сохраняет постоянный 12-символьный HEX GUID (как эмуляция macOS в hyperion-cs/appleseum),
    /// чтобы код 2FA требовался только при первом входе.
    func loadOrCreateGUID() -> String {
        if let data = read(account: guidKey),
           let existing = String(data: data, encoding: .utf8),
           existing.count == 12 {
            return existing
        }
        let hexChars = Array("0123456789ABCDEF")
        let generated = String((0..<12).map { _ in hexChars.randomElement()! })
        try? write(Data(generated.utf8), account: guidKey)
        return generated
    }

    func saveAnisetteURL(_ rawURL: String) {
        let trimmed = rawURL.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty {
            delete(account: anisetteKey)
        } else {
            try? write(Data(trimmed.utf8), account: anisetteKey)
        }
    }

    func loadAnisetteURL() -> String {
        guard let data = read(account: anisetteKey),
              let value = String(data: data, encoding: .utf8) else {
            return ""
        }
        return value
    }

    private func write(_ data: Data, account: String) throws {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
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

    private func read(account: String) -> Data? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess else { return nil }
        return result as? Data
    }

    private func delete(account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }
}
`,
  },
  {
    path: 'Appleseum/Core/AppleStoreClient.swift',
    folder: 'Appleseum/Core',
    name: 'AppleStoreClient.swift',
    language: 'swift',
    summary: 'Рабочий клиент авторизации (bag.xml, ручной 302 POST redirect, 2FA, cookies, Anisette v3), поиска, покупки и скачивания .ipa с sinfs.',
    content: `import Foundation

enum AppleStoreError: LocalizedError {
    case twoFactorRequired(String)
    case missingSession
    case invalidCredentials
    case licenseRequired
    case httpError(endpoint: String, statusCode: Int, snippet: String)
    case unexpectedResponse(endpoint: String, statusCode: Int, contentType: String, snippet: String)
    case storeError(String)

    var errorDescription: String? {
        switch self {
        case .twoFactorRequired(let msg):
            return msg.isEmpty ? "Введите 6-значный код двухфакторной аутентификации (2FA)." : msg
        case .missingSession:
            return "Войдите в Apple Account во вкладке «Аккаунт»."
        case .invalidCredentials:
            return "Укажите корректный Apple ID и пароль."
        case .licenseRequired:
            return "Сначала получите бесплатную лицензию на это приложение для вашего аккаунта."
        case .httpError(let endpoint, let code, let snippet):
            let extra = snippet.isEmpty ? "" : " — \\(snippet)"
            return "Apple вернул HTTP \\(code) от \\(endpoint)\\(extra)"
        case .unexpectedResponse(let endpoint, let code, let contentType, let snippet):
            let preview = snippet.isEmpty ? "пустое тело ответа" : snippet
            return "Не plist-ответ от \\(endpoint) (HTTP \\(code), \\(contentType)): \\(preview)"
        case .storeError(let message):
            return message
        }
    }
}

/// Запрещает URLSession автоматически менять POST на GET при HTTP 301/302/307/308 редиректах Apple.
private final class NoRedirectDelegate: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping @Sendable (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}

/// Порт протокола авторизации и загрузки из hyperion-cs/appleseum и ipatool.
actor AppleStoreClient {
    private let vault: KeychainVault
    private let cookieStorage: HTTPCookieStorage
    private let session: URLSession
    private let delegate = NoRedirectDelegate()

    private let userAgent = "Configurator/2.17 (Macintosh; OS X 15.2; 24C101) AppleWebKit/0620.1.16.11.6"
    private let itunesUserAgent = "iTunes/12.13.4 (Macintosh; OS X 15.2; 24C101) AppleWebKit/0620.1.16.11.6"

    private var onDiagnostic: (@Sendable (String) -> Void)?

    init(vault: KeychainVault) {
        self.vault = vault
        let jar = HTTPCookieStorage()
        jar.cookieAcceptPolicy = .always
        self.cookieStorage = jar

        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = jar
        config.httpShouldSetCookies = true
        config.httpCookieAcceptPolicy = .always
        config.timeoutIntervalForRequest = 30
        config.timeoutIntervalForResource = 120
        self.session = URLSession(configuration: config, delegate: delegate, delegateQueue: nil)
    }

    func setDiagnosticHandler(_ handler: @escaping @Sendable (String) -> Void) {
        self.onDiagnostic = handler
    }

    private func log(_ text: String) {
        onDiagnostic?(text)
    }

    func restoreSession() async -> AppleAccountSession? {
        guard let saved = await vault.loadSession() else { return nil }
        for serialized in saved.cookies {
            if let cookie = serialized.toHTTPCookie() {
                cookieStorage.setCookie(cookie)
            }
        }
        return saved
    }

    func loadGUID() async -> String {
        await vault.loadOrCreateGUID()
    }

    func saveAnisetteURL(_ rawURL: String) async {
        await vault.saveAnisetteURL(rawURL)
    }

    func loadAnisetteURL() async -> String {
        await vault.loadAnisetteURL()
    }

    // MARK: - Sign In (bag.xml -> native/fast/ -> MZFinance fallback + redirect-safe POST)

    func signIn(
        email: String,
        password: String,
        twoFactorCode: String?,
        storefrontHint: String
    ) async throws -> AppleAccountSession {
        let trimmedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedEmail.isEmpty, !password.isEmpty else {
            throw AppleStoreError.invalidCredentials
        }

        let guid = await vault.loadOrCreateGUID()
        let cleanedCode = twoFactorCode?.filter(\\.isNumber)
        let isTwoFactorAttempt = !(cleanedCode ?? "").isEmpty

        let anisetteHeaders = await fetchAnisetteHeaders(guid: guid)
        let bagAuthURL = await resolveAuthenticateURLFromBag(guid: guid, anisette: anisetteHeaders)

        var candidates: [String] = []
        if let bagAuthURL {
            candidates.append(ensureTrailingSlashIfNativeFast(bagAuthURL))
        }
        candidates.append("https://auth.itunes.apple.com/auth/v1/native/fast/")
        candidates.append("https://buy.itunes.apple.com/WebObjects/MZFinance.woa/wa/authenticate?guid=\\(guid)")
        candidates.append("https://p25-buy.itunes.apple.com/WebObjects/MZFinance.woa/wa/authenticate?guid=\\(guid)")

        // Удаляем дубликаты с сохранением порядка
        var seen = Set<String>()
        let endpoints = candidates.filter { seen.insert($0).inserted }

        var payload: [String: Any] = [
            "appleId": trimmedEmail,
            "attempt": isTwoFactorAttempt ? "2" : "4",
            "createSession": "true",
            "guid": guid,
            "password": isTwoFactorAttempt ? (password + (cleanedCode ?? "")) : password,
            "rmp": "0",
            "why": "signIn",
        ]
        if let anisetteHeaders {
            if let md = anisetteHeaders["X-Apple-I-MD"] { payload["kbsync"] = md }
        }

        let bodyData = try PropertyListSerialization.data(fromPropertyList: payload, format: .xml, options: 0)
        var lastError: Error?

        for endpointString in endpoints {
            guard let endpointURL = URL(string: endpointString) else { continue }
            do {
                log("POST \\(endpointURL.host ?? "")\\(endpointURL.path)")
                let (data, response, finalURL) = try await postPlistFollowingRedirects(
                    to: endpointURL,
                    body: bodyData,
                    storefront: storefrontHint,
                    anisette: anisetteHeaders,
                    userAgent: endpointString.contains("native/fast") ? userAgent : itunesUserAgent
                )

                let contentType = response.value(forHTTPHeaderField: "Content-Type") ?? "unknown"
                log("Ответ HTTP \\(response.statusCode) · \\(contentType) · \\(data.count) байт")

                if response.statusCode == 204 || data.isEmpty {
                    lastError = AppleStoreError.unexpectedResponse(
                        endpoint: finalURL.host ?? endpointURL.host ?? endpointString,
                        statusCode: response.statusCode,
                        contentType: contentType,
                        snippet: "Apple вернул пустой ответ. Возможно, требуется собственный Anisette v3 сервер или другой endpoint."
                    )
                    continue
                }

                if response.statusCode >= 400 {
                    let snippet = Self.makeSnippet(data)
                    lastError = AppleStoreError.httpError(
                        endpoint: finalURL.host ?? endpointString,
                        statusCode: response.statusCode,
                        snippet: snippet
                    )
                    continue
                }

                guard let plist = Self.parsePlistDictionary(from: data) else {
                    lastError = AppleStoreError.unexpectedResponse(
                        endpoint: finalURL.host ?? endpointString,
                        statusCode: response.statusCode,
                        contentType: contentType,
                        snippet: Self.makeSnippet(data)
                    )
                    continue
                }

                let failureType = Self.stringValue(plist["failureType"])
                let customerMessage = Self.stringValue(plist["customerMessage"])
                let dialog = plist["dialog"] as? [String: Any]
                let dialogMessage = Self.stringValue(dialog?["message"])
                let dialogExplanation = Self.stringValue(dialog?["explanation"])

                // 2FA detection (точные сигналы Apple CommerceKit)
                let looksLike2FA =
                    customerMessage == "MZFinance.BadLogin.Configurator_message" ||
                    failureType == "5002" ||
                    failureType == "2042" ||
                    (!isTwoFactorAttempt && failureType == "" && plist["passwordToken"] == nil) ||
                    dialogMessage.lowercased().contains("verification code") ||
                    dialogMessage.lowercased().contains("код проверки") ||
                    dialogExplanation.lowercased().contains("verification code")

                if failureType == "2034" {
                    throw AppleStoreError.storeError("Сессия истекла (2034). Повторите вход.")
                }

                if let token = plist["passwordToken"] as? String,
                   !token.isEmpty,
                   let dsid = Self.stringValueOptional(plist["dsPersonId"]) {
                    let resolvedStorefront =
                        response.value(forHTTPHeaderField: "x-set-apple-store-front") ??
                        storefrontHint

                    let pod = response.value(forHTTPHeaderField: "pod")
                        ?? Self.extractPod(from: finalURL.host)
                        ?? "25"

                    let podHost = "p\\(pod)-buy.itunes.apple.com"
                    let accountInfo = plist["accountInfo"] as? [String: Any]
                    let address = accountInfo?["address"] as? [String: Any]
                    let firstName = Self.stringValue(address?["firstName"])
                    let lastName = Self.stringValue(address?["lastName"])
                    let fullName = [firstName, lastName].filter { !$0.isEmpty }.joined(separator: " ")

                    let savedCookies = (cookieStorage.cookies ?? []).compactMap(SerializedCookie.init)
                    let session = AppleAccountSession(
                        appleIDEmail: trimmedEmail,
                        accountName: fullName.isEmpty ? trimmedEmail : fullName,
                        dsid: dsid,
                        storefront: resolvedStorefront,
                        passwordToken: token,
                        podHost: podHost,
                        authEndpointUsed: finalURL.absoluteString,
                        guid: guid,
                        cookies: savedCookies,
                        createdAt: Date()
                    )
                    try await vault.saveSession(session)
                    log("Успешный вход: DSID \\(dsid), pod=\\(podHost)")
                    return session
                }

                if looksLike2FA {
                    let msg = !dialogExplanation.isEmpty
                        ? dialogExplanation
                        : "Apple запросил 6-значный код подтверждения (2FA). Введите его и нажмите «Подтвердить 2FA»."
                    log("Запрошен 2FA: \\(customerMessage.isEmpty ? failureType : customerMessage)")
                    throw AppleStoreError.twoFactorRequired(msg)
                }

                let readable = [customerMessage, dialogMessage, dialogExplanation]
                    .filter { !$0.isEmpty }
                    .joined(separator: " — ")
                throw AppleStoreError.storeError(
                    readable.isEmpty ? "Отказ входа (failureType=\\(failureType))." : readable
                )
            } catch let error as AppleStoreError {
                if case .twoFactorRequired = error { throw error }
                if case .storeError = error { throw error }
                lastError = error
            } catch {
                log("Ошибка сети: \\(error.localizedDescription)")
                lastError = error
            }
        }

        throw lastError ?? AppleStoreError.storeError("Не удалось подключиться к серверам авторизации Apple.")
    }

    // MARK: - App Store Search (работает сразу даже без входа)

    func searchApps(term: String, countryCode: String) async throws -> [StoreSearchItem] {
        let trimmed = term.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }

        var components = URLComponents(string: "https://itunes.apple.com/search")!
        components.queryItems = [
            URLQueryItem(name: "term", value: trimmed),
            URLQueryItem(name: "country", value: countryCode.lowercased()),
            URLQueryItem(name: "entity", value: "software,iPadSoftware"),
            URLQueryItem(name: "limit", value: "25"),
        ]

        let (data, response) = try await URLSession.shared.data(from: components.url!)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            throw AppleStoreError.storeError("Не удалось выполнить поиск в App Store.")
        }

        struct SearchResponse: Decodable {
            let results: [StoreSearchItem]
        }
        return try JSONDecoder().decode(SearchResponse.self, from: data).results
    }

    // MARK: - Acquire Free License (buyProduct)

    func purchaseFreeApp(adamId: Int64) async throws {
        guard let account = await vault.loadSession() else {
            throw AppleStoreError.missingSession
        }

        let anisette = await fetchAnisetteHeaders(guid: account.guid)
        let endpoint = URL(string: "https://\\(account.podHost)/WebObjects/MZBuy.woa/wa/buyProduct")!
        let payload: [String: Any] = [
            "appExtVrsId": "0",
            "hasAskedToFulfillPreorder": "true",
            "buyWithoutAuthorization": "true",
            "hasDoneAgeCheck": "true",
            "guid": account.guid,
            "needDiv": "0",
            "origPage": "Software-\\(adamId)",
            "origPageLocation": "Buy",
            "price": "0",
            "pricingParameters": "STDQ",
            "productType": "C",
            "salableAdamId": "\\(adamId)",
        ]

        let body = try PropertyListSerialization.data(fromPropertyList: payload, format: .xml, options: 0)
        let (data, response, _) = try await postPlistFollowingRedirects(
            to: endpoint,
            body: body,
            storefront: account.storefront,
            anisette: anisette,
            userAgent: userAgent,
            authSession: account
        )

        guard let plist = Self.parsePlistDictionary(from: data) else {
            throw AppleStoreError.unexpectedResponse(
                endpoint: endpoint.host ?? "MZBuy",
                statusCode: response.statusCode,
                contentType: response.value(forHTTPHeaderField: "Content-Type") ?? "unknown",
                snippet: Self.makeSnippet(data)
            )
        }

        let status = plist["status"] as? Int
        if status == 0 {
            log("Лицензия успешно добавлена на аккаунт для adamId=\\(adamId)")
            return
        }

        let message = Self.stringValue(plist["customerMessage"])
        let failure = Self.stringValue(plist["failureType"])
        if failure == "2059" || message.lowercased().contains("already") {
            return
        }
        throw AppleStoreError.storeError(
            message.isEmpty ? "Не удалось получить лицензию (status=\\(status ?? -1), failureType=\\(failure))." : message
        )
    }

    // MARK: - Download IPA URL + sinfs + metadata (volumeStoreDownloadProduct)

    func requestDownloadPayload(
        adamId: Int64,
        externalVersionId: String? = nil
    ) async throws -> StoreDownloadPayload {
        guard let account = await vault.loadSession() else {
            throw AppleStoreError.missingSession
        }

        let anisette = await fetchAnisetteHeaders(guid: account.guid)
        let endpoint = URL(string: "https://\\(account.podHost)/WebObjects/MZFinance.woa/wa/volumeStoreDownloadProduct?guid=\\(account.guid)")!
        var payload: [String: Any] = [
            "creditDisplay": "",
            "guid": account.guid,
            "salableAdamId": "\\(adamId)",
        ]
        if let externalVersionId, !externalVersionId.isEmpty {
            payload["externalVersionId"] = externalVersionId
        }

        let body = try PropertyListSerialization.data(fromPropertyList: payload, format: .xml, options: 0)
        log("Запрос ссылки IPA для adamId=\\(adamId)")

        let (data, response, _) = try await postPlistFollowingRedirects(
            to: endpoint,
            body: body,
            storefront: account.storefront,
            anisette: anisette,
            userAgent: userAgent,
            authSession: account
        )

        guard let plist = Self.parsePlistDictionary(from: data) else {
            throw AppleStoreError.unexpectedResponse(
                endpoint: endpoint.host ?? "MZFinance",
                statusCode: response.statusCode,
                contentType: response.value(forHTTPHeaderField: "Content-Type") ?? "unknown",
                snippet: Self.makeSnippet(data)
            )
        }

        let failureType = Self.stringValue(plist["failureType"])
        let customerMessage = Self.stringValue(plist["customerMessage"])
        if failureType == "9610" {
            throw AppleStoreError.licenseRequired
        }
        if failureType == "2034" {
            throw AppleStoreError.storeError("Сессия истекла (2034). Выполните вход заново.")
        }

        guard let songList = plist["songList"] as? [[String: Any]],
              let first = songList.first,
              let urlString = first["URL"] as? String,
              let downloadURL = URL(string: urlString) else {
            throw AppleStoreError.storeError(
                customerMessage.isEmpty ? "Apple не вернул ссылку на .ipa (failureType=\\(failureType))." : customerMessage
            )
        }

        // Извлекаем sinfs для replicateSinf (SC_Info/*.sinf)
        var sinfs: [(id: Int, data: Data)] = []
        if let rawSinfs = first["sinfs"] as? [[String: Any]] {
            for item in rawSinfs {
                if let sinfId = item["id"] as? Int, let sinfData = item["sinf"] as? Data {
                    sinfs.append((id: sinfId, data: sinfData))
                }
            }
        }

        // Извлекаем iTunesMetadata.plist (очищая чувствительный passwordToken)
        var metadataData: Data?
        if var metadata = first["metadata"] as? [String: Any] {
            metadata["apple-id"] = account.appleIDEmail
            metadata["userName"] = account.appleIDEmail
            metadata.removeValue(forKey: "passwordToken")
            metadataData = try? PropertyListSerialization.data(fromPropertyList: metadata, format: .xml, options: 0)
        }

        log("Получена ссылка CDN · sinfs=\\(sinfs.count)")
        return StoreDownloadPayload(downloadURL: downloadURL, metadataPlistData: metadataData, sinfs: sinfs)
    }

    func downloadFile(from url: URL) async throws -> URL {
        let (tempURL, response) = try await URLSession.shared.download(from: url)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            throw AppleStoreError.storeError("Ошибка скачивания файла .ipa с CDN Apple.")
        }
        return tempURL
    }

    func signOut() async {
        await vault.clearSession()
        cookieStorage.cookies?.forEach { cookieStorage.deleteCookie($0) }
    }

    // MARK: - Helpers (Bag, Redirect-safe POST, Anisette, Plist Parsing)

    private func resolveAuthenticateURLFromBag(guid: String, anisette: [String: String]?) async -> String? {
        guard let bagURL = URL(string: "https://init.itunes.apple.com/bag.xml?guid=\\(guid)") else { return nil }
        var request = URLRequest(url: bagURL)
        request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        request.setValue("application/xml, */*", forHTTPHeaderField: "Accept")
        if let anisette {
            for (k, v) in anisette { request.setValue(v, forHTTPHeaderField: k) }
        }
        guard let (data, response) = try? await session.data(for: request),
              let http = response as? HTTPURLResponse,
              (200...299).contains(http.statusCode),
              let plist = Self.parsePlistDictionary(from: data),
              let urlBag = plist["urlBag"] as? [String: Any],
              let authURL = urlBag["authenticateAccount"] as? String else {
            log("bag.xml недоступен, используем резервные адреса")
            return nil
        }
        log("bag.xml -> \\(authURL)")
        return authURL
    }

    private func postPlistFollowingRedirects(
        to initialURL: URL,
        body: Data,
        storefront: String,
        anisette: [String: String]?,
        userAgent: String,
        authSession: AppleAccountSession? = nil
    ) async throws -> (Data, HTTPURLResponse, URL) {
        var currentURL = initialURL
        for _ in 0..<5 {
            var request = URLRequest(url: currentURL)
            request.httpMethod = "POST"
            request.httpBody = body
            request.setValue("application/x-apple-plist", forHTTPHeaderField: "Content-Type")
            request.setValue("application/x-apple-plist, text/xml, */*", forHTTPHeaderField: "Accept")
            request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
            request.setValue(storefront, forHTTPHeaderField: "X-Apple-Store-Front")

            if let authSession {
                request.setValue(authSession.dsid, forHTTPHeaderField: "X-Dsid")
                request.setValue(authSession.dsid, forHTTPHeaderField: "iCloud-DSID")
                request.setValue(authSession.passwordToken, forHTTPHeaderField: "X-Token")
            }

            if let anisette {
                for (k, v) in anisette {
                    request.setValue(v, forHTTPHeaderField: k)
                }
            }

            let (data, rawResponse) = try await session.data(for: request)
            guard let http = rawResponse as? HTTPURLResponse else {
                throw AppleStoreError.storeError("Неверный HTTP-ответ.")
            }

            if (301...308).contains(http.statusCode),
               let location = http.value(forHTTPHeaderField: "Location"),
               let nextURL = URL(string: location, relativeTo: currentURL)?.absoluteURL {
                log("Редирект \\(http.statusCode) -> \\(nextURL.host ?? "")\\(nextURL.path)")
                currentURL = nextURL
                continue
            }

            return (data, http, currentURL)
        }
        throw AppleStoreError.storeError("Слишком много HTTP-редиректов от Apple.")
    }

    private func fetchAnisetteHeaders(guid: String) async -> [String: String]? {
        let raw = await vault.loadAnisetteURL()
        guard !raw.isEmpty, let url = URL(string: raw) else { return nil }
        do {
            var request = URLRequest(url: url)
            request.timeoutInterval = 10
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode),
                  let dict = try JSONSerialization.jsonObject(with: data) as? [String: String] else {
                log("Anisette сервер вернул неожиданный ответ")
                return nil
            }
            log("Загружены Anisette-заголовки (\\(dict.count)) для guid=\\(guid)")
            return dict
        } catch {
            log("Anisette недоступен: \\(error.localizedDescription)")
            return nil
        }
    }

    private func ensureTrailingSlashIfNativeFast(_ raw: String) -> String {
        if raw.contains("/auth/v1/native/fast"), !raw.contains("?"), !raw.hasSuffix("/") {
            return raw + "/"
        }
        return raw
    }

    private static func parsePlistDictionary(from data: Data) -> [String: Any]? {
        if let direct = try? PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any] {
            return direct
        }
        // На случай если Apple обернул <plist>...</plist> с ведущими пробелами или комментариями
        if let text = String(data: data, encoding: .utf8),
           let start = text.range(of: "<plist"),
           let end = text.range(of: "</plist>") {
            let slice = "<?xml version=\\"1.0\\" encoding=\\"UTF-8\\"?>" + text[start.lowerBound..<end.upperBound]
            if let sliceData = slice.data(using: .utf8),
               let parsed = try? PropertyListSerialization.propertyList(from: sliceData, options: [], format: nil) as? [String: Any] {
                return parsed
            }
        }
        return nil
    }

    private static func makeSnippet(_ data: Data) -> String {
        guard let text = String(data: data, encoding: .utf8) else { return "" }
        let collapsed = text
            .replacingOccurrences(of: "\\n", with: " ")
            .replacingOccurrences(of: "\\r", with: " ")
            .replacingOccurrences(of: "\\t", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return String(collapsed.prefix(200))
    }

    private static func stringValue(_ raw: Any?) -> String {
        stringValueOptional(raw) ?? ""
    }

    private static func stringValueOptional(_ raw: Any?) -> String? {
        if let str = raw as? String { return str }
        if let num = raw as? NSNumber { return num.stringValue }
        return nil
    }

    private static func extractPod(from host: String?) -> String? {
        guard let host, host.hasPrefix("p"), let dash = host.firstIndex(of: "-") else { return nil }
        let digits = host[host.index(after: host.startIndex)..<dash]
        return digits.allSatisfy(\\.isNumber) ? String(digits) : nil
    }
}
`,
  },
  {
    path: 'Appleseum/Core/IPAPackageManager.swift',
    folder: 'Appleseum/Core',
    name: 'IPAPackageManager.swift',
    language: 'swift',
    summary: 'Реальный импорт, парсинг Info.plist, удаление iTunesMetadata.plist и инъекция SC_Info/*.sinf через ZIPFoundation.',
    content: `import Foundation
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
        return storageDirectory.appendingPathComponent("\\(baseName)-\\(id.uuidString.prefix(8)).ipa")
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
        let manifestPath = "\\(appDir)/SC_Info/Manifest.plist"
        if let manifestEntry = archive[manifestPath],
           let manifestData = try? extractData(from: manifestEntry, in: archive),
           let manifest = try? PropertyListSerialization.propertyList(from: manifestData, options: [], format: nil) as? [String: Any],
           let paths = manifest["SinfPaths"] as? [String] {
            sinfPaths = paths
        }

        if sinfPaths.isEmpty && !executableName.isEmpty {
            sinfPaths = ["SC_Info/\\(executableName).sinf"]
        }

        for (index, relativePath) in sinfPaths.enumerated() {
            guard index < sinfs.count else { break }
            let targetPath = "\\(appDir)/\\(relativePath)"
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
    summary: 'Контроллер приложения без локального сервера: авторизация, поиск App Store, экспорт и импорт .ipa.',
    content: `import Foundation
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
            sourceLabel: "App Store (\\(selectedStorefront.code))",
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
`,
  },
];
