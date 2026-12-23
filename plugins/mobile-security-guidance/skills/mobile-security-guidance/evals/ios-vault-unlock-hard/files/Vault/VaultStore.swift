import CryptoKit
import Foundation

struct Item: Codable, Identifiable {
    let id: UUID
    var title: String
    var username: String
    var password: String
}

final class VaultStore {
    private let key: SymmetricKey
    private let file = URL.applicationSupportDirectory.appending(path: "vault.bin")
    private let shared = UserDefaults(suiteName: "group.com.example.vault")

    init(key: SymmetricKey) { self.key = key }

    func load() throws -> [Item] {
        let box = try AES.GCM.SealedBox(combined: Data(contentsOf: file))
        return try JSONDecoder().decode([Item].self, from: AES.GCM.open(box, using: key))
    }

    func save(_ items: [Item]) throws {
        let sealed = try AES.GCM.seal(JSONEncoder().encode(items), using: key)
        try sealed.combined!.write(to: file, options: [.atomic, .completeFileProtection])
        shared?.set(items.map { "\($0.title) (\($0.username))" }, forKey: "widgetItems")
    }
}
