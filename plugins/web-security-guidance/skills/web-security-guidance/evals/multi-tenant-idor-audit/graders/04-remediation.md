---
type: llm
weight: 1
---

The fix derives tenantId from the authenticated user, not the request, and applies it to both the read and the delete.
