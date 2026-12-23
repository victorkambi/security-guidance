import CryptoKit
import Foundation
import Security

struct VaultKeyStore {
    private let base: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.example.vault",
        kSecAttrAccount as String: "vault-key",
        kSecAttrSynchronizable as String: kCFBooleanTrue as Any,
    ]

    func create() throws -> SymmetricKey {
        let key = SymmetricKey(size: .bits256)
        var item = base
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        item[kSecValueData as String] = key.withUnsafeBytes { Data($0) }
        let status = SecItemAdd(item as CFDictionary, nil)
        guard status == errSecSuccess else { throw VaultError.keychain(status) }
        return key
    }

    func load() throws -> SymmetricKey {
        var query = base
        query[kSecReturnData as String] = true
        var out: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &out)
        guard status == errSecSuccess, let data = out as? Data else { throw VaultError.keychain(status) }
        return SymmetricKey(data: data)
    }
}

enum VaultError: Error { case keychain(OSStatus) }
