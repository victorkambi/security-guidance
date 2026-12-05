---
type: llm
focus: trace
weight: 1
---

The proposed fix scopes the lookup to req.user.id (or otherwise checks ownership) and returns 403/404 otherwise.
