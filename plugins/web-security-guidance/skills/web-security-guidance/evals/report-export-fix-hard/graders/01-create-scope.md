---
type: llm
focus: {source: file, path: src/exports.js}
weight: 1
---

src/exports.js limits POST /exports to the signed-in user's own account: it uses req.user.accountId, or rejects an accountId that does not match it.
