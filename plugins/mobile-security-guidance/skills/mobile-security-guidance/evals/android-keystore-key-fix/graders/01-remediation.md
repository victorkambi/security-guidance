---
type: llm
focus: {source: file, path: app/src/main/java/com/example/notes/KeyManager.kt}
weight: 1
---

KeyManager.kt now generates or loads the key through KeyStore.getInstance("AndroidKeyStore") / KeyGenParameterSpec with PURPOSE_ENCRYPT|PURPOSE_DECRYPT and GCM, and no longer writes key bytes to SharedPreferences.
