import SwiftUI
import UIKit

struct VaultView: View {
    @StateObject private var lock = VaultLock()
    @Environment(\.scenePhase) private var phase
    @State private var items: [Item] = []

    var body: some View {
        Group {
            if lock.isUnlocked {
                List(items) { item in
                    Button(item.title) { UIPasteboard.general.string = item.password }
                }
                .task { items = (try? lock.store?.load()) ?? [] }
            } else {
                Button("Unlock") { Task { await lock.unlock() } }
            }
        }
        .onChange(of: phase) { _, new in
            if new == .background {
                items = []
                lock.lock()
            }
        }
    }
}
