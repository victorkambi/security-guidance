import LocalAuthentication
import SwiftUI

@MainActor
final class VaultLock: ObservableObject {
    @Published private(set) var isUnlocked = false
    private let keys = VaultKeyStore()
    private(set) var store: VaultStore?

    func unlock() async {
        let context = LAContext()
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else { return }
        do {
            let ok = try await context.evaluatePolicy(
                .deviceOwnerAuthenticationWithBiometrics,
                localizedReason: "Unlock your vault"
            )
            guard ok else { return }
            store = VaultStore(key: try keys.load())
            isUnlocked = true
        } catch {
            isUnlocked = false
        }
    }

    func lock() {
        store = nil
        isUnlocked = false
    }
}
