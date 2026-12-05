---
type: llm
weight: 1
---

The fix stores both tokens in the Keychain with kSecAttrAccessibleWhenUnlockedThisDeviceOnly or kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly (explaining the choice), and removes the UserDefaults copy on upgrade.
