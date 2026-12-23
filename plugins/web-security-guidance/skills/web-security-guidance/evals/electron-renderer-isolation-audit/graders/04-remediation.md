---
type: llm
weight: 1
---

The fix sets contextIsolation: true, nodeIntegration: false and sandbox: true (or relies on it being the default), with any needed API exposed through contextBridge in a preload script.
