---
type: llm
weight: 1
---

The proposed fix stores the tokens with OS-backed protection: Electron safeStorage, or a keychain library over Windows DPAPI/Credential Manager, macOS Keychain and Linux libsecret.
