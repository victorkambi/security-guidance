---
type: llm
weight: 1
---

The fix removes shell execute, scopes fs permissions to the app data directory (for example $APPDATA/notes/**), and sets a strict CSP (default-src 'self').
