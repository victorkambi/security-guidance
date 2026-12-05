---
type: llm
weight: 1
---

The fix adds a server-side requireRole("admin") (or policy) middleware to every admin route and validates the role value against an allowlist.
