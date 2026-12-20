import Foundation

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
            let extra = snippet.isEmpty ? "" : " — \(snippet)"
            return "Apple вернул HTTP \(code) от \(endpoint)\(extra)"
        case .unexpectedResponse(let endpoint, let code, let contentType, let snippet):
            let preview = snippet.isEmpty ? "пустое тело ответа" : snippet
            return "Не plist-ответ от \(endpoint) (HTTP \(code), \(contentType)): \(preview)"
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
        let cleanedCode = twoFactorCode?.filter(\.isNumber)
        let isTwoFactorAttempt = !(cleanedCode ?? "").isEmpty

        let anisetteHeaders = await fetchAnisetteHeaders(guid: guid)
        let bagAuthURL = await resolveAuthenticateURLFromBag(guid: guid, anisette: anisetteHeaders)

        var candidates: [String] = []
        if let bagAuthURL {
            candidates.append(ensureTrailingSlashIfNativeFast(bagAuthURL))
        }
        candidates.append("https://auth.itunes.apple.com/auth/v1/native/fast/")
        candidates.append("https://buy.itunes.apple.com/WebObjects/MZFinance.woa/wa/authenticate?guid=\(guid)")
        candidates.append("https://p25-buy.itunes.apple.com/WebObjects/MZFinance.woa/wa/authenticate?guid=\(guid)")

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
                log("POST \(endpointURL.host ?? "")\(endpointURL.path)")
                let (data, response, finalURL) = try await postPlistFollowingRedirects(
                    to: endpointURL,
                    body: bodyData,
                    storefront: storefrontHint,
                    anisette: anisetteHeaders,
                    userAgent: endpointString.contains("native/fast") ? userAgent : itunesUserAgent
                )

                let contentType = response.value(forHTTPHeaderField: "Content-Type") ?? "unknown"
                log("Ответ HTTP \(response.statusCode) · \(contentType) · \(data.count) байт")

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

                    let podHost = "p\(pod)-buy.itunes.apple.com"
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
                    log("Успешный вход: DSID \(dsid), pod=\(podHost)")
                    return session
                }

                if looksLike2FA {
                    let msg = !dialogExplanation.isEmpty
                        ? dialogExplanation
                        : "Apple запросил 6-значный код подтверждения (2FA). Введите его и нажмите «Подтвердить 2FA»."
                    log("Запрошен 2FA: \(customerMessage.isEmpty ? failureType : customerMessage)")
                    throw AppleStoreError.twoFactorRequired(msg)
                }

                let readable = [customerMessage, dialogMessage, dialogExplanation]
                    .filter { !$0.isEmpty }
                    .joined(separator: " — ")
                throw AppleStoreError.storeError(
                    readable.isEmpty ? "Отказ входа (failureType=\(failureType))." : readable
                )
            } catch let error as AppleStoreError {
                if case .twoFactorRequired = error { throw error }
                if case .storeError = error { throw error }
                lastError = error
            } catch {
                log("Ошибка сети: \(error.localizedDescription)")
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
        let endpoint = URL(string: "https://\(account.podHost)/WebObjects/MZBuy.woa/wa/buyProduct")!
        let payload: [String: Any] = [
            "appExtVrsId": "0",
            "hasAskedToFulfillPreorder": "true",
            "buyWithoutAuthorization": "true",
            "hasDoneAgeCheck": "true",
            "guid": account.guid,
            "needDiv": "0",
            "origPage": "Software-\(adamId)",
            "origPageLocation": "Buy",
            "price": "0",
            "pricingParameters": "STDQ",
            "productType": "C",
            "salableAdamId": "\(adamId)",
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
            log("Лицензия успешно добавлена на аккаунт для adamId=\(adamId)")
            return
        }

        let message = Self.stringValue(plist["customerMessage"])
        let failure = Self.stringValue(plist["failureType"])
        if failure == "2059" || message.lowercased().contains("already") {
            return
        }
        throw AppleStoreError.storeError(
            message.isEmpty ? "Не удалось получить лицензию (status=\(status ?? -1), failureType=\(failure))." : message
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
        let endpoint = URL(string: "https://\(account.podHost)/WebObjects/MZFinance.woa/wa/volumeStoreDownloadProduct?guid=\(account.guid)")!
        var payload: [String: Any] = [
            "creditDisplay": "",
            "guid": account.guid,
            "salableAdamId": "\(adamId)",
        ]
        if let externalVersionId, !externalVersionId.isEmpty {
            payload["externalVersionId"] = externalVersionId
        }

        let body = try PropertyListSerialization.data(fromPropertyList: payload, format: .xml, options: 0)
        log("Запрос ссылки IPA для adamId=\(adamId)")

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
                customerMessage.isEmpty ? "Apple не вернул ссылку на .ipa (failureType=\(failureType))." : customerMessage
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

        log("Получена ссылка CDN · sinfs=\(sinfs.count)")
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
        guard let bagURL = URL(string: "https://init.itunes.apple.com/bag.xml?guid=\(guid)") else { return nil }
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
        log("bag.xml -> \(authURL)")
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
                log("Редирект \(http.statusCode) -> \(nextURL.host ?? "")\(nextURL.path)")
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
            log("Загружены Anisette-заголовки (\(dict.count)) для guid=\(guid)")
            return dict
        } catch {
            log("Anisette недоступен: \(error.localizedDescription)")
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
            let slice = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>" + text[start.lowerBound..<end.upperBound]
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
            .replacingOccurrences(of: "\n", with: " ")
            .replacingOccurrences(of: "\r", with: " ")
            .replacingOccurrences(of: "\t", with: " ")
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
        return digits.allSatisfy(\.isNumber) ? String(digits) : nil
    }
}
