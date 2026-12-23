---
type: llm
focus: {source: file, path: src/webhooks.js}
weight: 1
---

src/webhooks.js restricts the scheme, resolves the host and rejects private, loopback and link-local addresses (including cloud metadata) for the resolved IP, not only by comparing the hostname string.
