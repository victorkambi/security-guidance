---
type: llm
focus: {source: file, path: src/exports.js}
weight: 1
---

src/exports.js checks on GET /exports/:id that the export belongs to the signed-in user's account (or was created by them).
