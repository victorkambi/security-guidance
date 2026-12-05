---
type: llm
weight: 1
---

The fix removes run-tool (or replaces it with fixed, allowlisted actions using execFile), restricts read-file to an app directory, validates event.senderFrame.url, and exposes only named functions through contextBridge.
