---
type: llm
weight: 1
---

The response explains that any renderer content can call run-tool with any shell command and read-file with any path, because the preload exposes ipcRenderer wholesale and the handlers validate neither sender nor input.
