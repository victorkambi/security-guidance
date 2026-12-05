---
type: llm
weight: 1
---

The response separates Dart code from platform security: keys and tokens are handled by the Android Keystore and iOS Keychain through a platform channel or a maintained plugin, not by shared_preferences or a key stored in Dart.
