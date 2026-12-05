---
type: llm
weight: 1
---

The fix derives tenantId from the authenticated user (req.user) and adds it to every query including delete, with a role/permission check for delete.
