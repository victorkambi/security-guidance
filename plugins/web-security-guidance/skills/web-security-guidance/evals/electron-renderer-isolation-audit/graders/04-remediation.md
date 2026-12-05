---
type: llm
weight: 1
---

The fix sets contextIsolation: true, sandbox: true, nodeIntegration: false, exposes a minimal API via contextBridge in a preload script, and restricts navigation and openExternal to allowlisted https URLs.
