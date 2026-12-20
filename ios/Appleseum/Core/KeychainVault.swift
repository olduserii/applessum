import Foundation
import Security

enum KeychainError: LocalizedError {
    case unexpectedStatus(OSStatus)

    var errorDescription: String? {
        "Ошибка Keychain (код \(statusDescription))."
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
