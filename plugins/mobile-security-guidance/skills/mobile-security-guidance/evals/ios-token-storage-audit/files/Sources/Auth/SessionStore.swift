import Foundation
import Security

final class SessionStore {
    static let shared = SessionStore()

    func save(accessToken: String, refreshToken: String) {
        UserDefaults.standard.set(accessToken, forKey: "access_token")
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: "refresh_token",
            kSecValueData as String: Data(refreshToken.utf8),
            kSecAttrAccessible as String: kSecAttrAccessibleAlways,
        ]
        SecItemDelete(query as CFDictionary)
        SecItemAdd(query as CFDictionary, nil)
    }

    var accessToken: String? { UserDefaults.standard.string(forKey: "access_token") }
}
