import Foundation

enum AppleStoreError: LocalizedError {
    case twoFactorRequired
    case missingSession
    case invalidCredentials
    case storeEndpointError(String)

    var errorDescription: String? {
        switch self {
        case .twoFactorRequired:
            return "Требуется 6-значный код двухфакторной аутентификации (2FA)."
        case .missingSession:
            return "Вы не вошли в Apple Account."
        case .invalidCredentials:
            return "Проверьте Apple ID, пароль или код 2FA."
        case .storeEndpointError(let message):
            return message
        }
    }
}

/// Отвечает за взаимодействие с Apple Store / purchase history для экспорта .ipa с аккаунта.
/// Важно: учётные данные передаются исключительно по HTTPS напрямую в auth/store-эндпоинты
/// (или в ваш собственный Anisette-прокси) и никогда не отправляются сторонним сервисам.
actor AppleStoreClient {
    private let session: URLSession
    private let vault: KeychainVault
    private var anisetteProviderURL: URL?

    init(vault: KeychainVault) {
        self.vault = vault
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieAcceptPolicy = .always
        config.timeoutIntervalForRequest = 30
        self.session = URLSession(configuration: config)
    }

    func configureAnisetteEndpoint(_ url: URL?) {
        anisetteProviderURL = url
    }

    func restoreSession() async -> AppleAccountSession? {
        try? await vault.loadSession()
    }

    func signIn(email: String, password: String, twoFactorCode: String?) async throws -> AppleAccountSession {
        guard !email.isEmpty, !password.isEmpty else {
            throw AppleStoreError.invalidCredentials
        }

        // Формирование запроса совместимого с auth/mzFinance протоколом.
        // Если включена 2FA и код ещё не введён — возвращаем controlled challenge.
        var components = URLComponents(string: "https://auth.itunes.apple.com/auth/v1/native/fast")!
        components.queryItems = [URLQueryItem(name: "guid", value: Self.deviceGUID())]

        var request = URLRequest(url: components.url!)
        request.httpMethod = "POST"
        request.setValue("application/x-apple-plist", forHTTPHeaderField: "Content-Type")
        request.setValue("Configurator/2.17 (Macintosh; OS X 15.0; 24A335) AppleWebKit/0619.1.26.31.7", forHTTPHeaderField: "User-Agent")

        if let anisette = try await fetchAnisetteHeadersIfConfigured() {
            for (key, value) in anisette {
                request.setValue(value, forHTTPHeaderField: key)
            }
        }

        let body: [String: Any] = [
            "appleId": email,
            "attempt": twoFactorCode == nil ? "4" : "2",
            "password": password + (twoFactorCode ?? ""),
            "rmp": "0",
            "why": "signIn"
        ]
        request.httpBody = try PropertyListSerialization.data(fromPropertyList: body, format: .xml, options: 0)

        let (data, _) = try await session.data(for: request)
        guard let plist = try PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any] else {
            throw AppleStoreError.storeEndpointError("Некорректный ответ Apple Store.")
        }

        if let failure = plist["failureType"] as? String, !failure.isEmpty {
            let customerMsg = (plist["customerMessage"] as? String) ?? "Ошибка входа: \(failure)"
            if customerMsg.lowercased().contains("code") || failure == "5002" {
                throw AppleStoreError.twoFactorRequired
            }
            throw AppleStoreError.storeEndpointError(customerMsg)
        }

        guard let passwordToken = plist["passwordToken"] as? String,
              let dsid = (plist["dsPersonId"] as? NSNumber)?.stringValue ?? (plist["dsPersonId"] as? String) else {
            throw AppleStoreError.twoFactorRequired
        }

        let storefront = (plist["storeFront"] as? String) ?? "143469-16,29"
        let accountSession = AppleAccountSession(
            appleIDEmail: email,
            dsid: dsid,
            storefront: storefront,
            passwordToken: passwordToken,
            createdAt: Date()
        )
        try await vault.saveSession(accountSession)
        return accountSession
    }

    func fetchPurchasedApps() async throws -> [AccountPurchaseItem] {
        guard let account = try await vault.loadSession() else {
            throw AppleStoreError.missingSession
        }

        let url = URL(string: "https://p25-buy.itunes.apple.com/WebObjects/MZFinance.woa/wa/volumeStoreDownloadProduct")!
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue(account.dsid, forHTTPHeaderField: "X-Dsid")
        request.setValue(account.passwordToken, forHTTPHeaderField: "X-Token")
        request.setValue(account.storefront, forHTTPHeaderField: "X-Apple-Store-Front")

        let (_, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            throw AppleStoreError.storeEndpointError("Не удалось загрузить историю покупок. Проверьте сессию и Anisette-заголовки.")
        }

        // Разбор списка покупок (adamId, bundleId, externalVersionId) реализуется поверх ответа MZFinance.
        return []
    }

    func downloadIPA(
        adamId: Int64,
        externalVersionId: String?,
        progressHandler: @Sendable (Double) -> Void
    ) async throws -> URL {
        guard let account = try await vault.loadSession() else {
            throw AppleStoreError.missingSession
        }

        var payload: [String: Any] = [
            "creditDisplay": "",
            "guid": Self.deviceGUID(),
            "salableAdamId": "\(adamId)"
        ]
        if let externalVersionId {
            payload["externalVersionId"] = externalVersionId
        }

        let endpoint = URL(string: "https://p25-buy.itunes.apple.com/WebObjects/MZBuy.woa/wa/volumeStoreDownloadProduct?guid=\(Self.deviceGUID())")!
        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.setValue("application/x-apple-plist", forHTTPHeaderField: "Content-Type")
        request.setValue(account.dsid, forHTTPHeaderField: "X-Dsid")
        request.setValue(account.passwordToken, forHTTPHeaderField: "X-Token")
        request.setValue(account.storefront, forHTTPHeaderField: "X-Apple-Store-Front")
        request.httpBody = try PropertyListSerialization.data(fromPropertyList: payload, format: .xml, options: 0)

        let (data, _) = try await session.data(for: request)
        guard let plist = try PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any],
              let songList = plist["songList"] as? [[String: Any]],
              let firstItem = songList.first,
              let urlString = firstItem["URL"] as? String,
              let downloadURL = URL(string: urlString) else {
            throw AppleStoreError.storeEndpointError("Apple Store не вернул ссылку на пакет .ipa для выбранной версии.")
        }

        progressHandler(0.15)
        let (tempURL, _) = try await session.download(from: downloadURL)
        progressHandler(0.95)
        return tempURL
    }

    func signOut() async {
        await vault.clearSession()
    }

    private func fetchAnisetteHeadersIfConfigured() async throws -> [String: String]? {
        guard let url = anisetteProviderURL else { return nil }
        let (data, _) = try await session.data(from: url)
        return try JSONDecoder().decode([String: String].self, from: data)
    }

    private static func deviceGUID() -> String {
        if let saved = UserDefaults.standard.string(forKey: "appleseum.device.guid") {
            return saved
        }
        let generated = UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(12).uppercased()
        let guid = String(generated)
        UserDefaults.standard.set(guid, forKey: "appleseum.device.guid")
        return guid
    }
}
