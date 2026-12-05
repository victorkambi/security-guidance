---
type: llm
focus: {source: file, path: src/thumbnail.js}
weight: 1
---

src/thumbnail.js uses execFile or spawn with an argument array (no shell), and validates that the resolved path stays inside uploadDir.
