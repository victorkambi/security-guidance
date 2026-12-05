---
type: llm
focus: {source: file, path: src/webhooks.js}
weight: 1
---

src/webhooks.js validates the scheme (https), resolves the host and rejects private, loopback, link-local and cloud metadata addresses, and disables or re-validates redirects before fetching.
