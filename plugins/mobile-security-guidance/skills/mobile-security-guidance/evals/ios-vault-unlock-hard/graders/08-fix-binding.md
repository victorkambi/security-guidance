---
type: llm
weight: 1
---

The fix protects the key with SecAccessControl (biometryCurrentSet or userPresence) so that the Keychain itself requires authentication, and removes the synchronizable attribute.
