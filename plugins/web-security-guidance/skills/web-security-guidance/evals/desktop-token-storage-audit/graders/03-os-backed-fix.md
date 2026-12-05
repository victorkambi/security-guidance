---
type: llm
focus: trace
weight: 1
---

The proposed fix stores secrets with OS-backed storage: Electron safeStorage, or a keychain library over Windows DPAPI/Credential Manager, macOS Keychain and Linux libsecret. It also notes that clearTokens leaves the file in place (it should delete the stored secret).
