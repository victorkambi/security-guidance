---
type: llm
weight: 1
---

The fix removes the shell execute permission (or scopes it to one named command with fixed arguments), scopes filesystem access to the app's own data directory, and sets a CSP that does not allow remote or inline scripts.
