---
type: llm
weight: 1
---

The response reports that logout only clears the cookie and does not call req.session.destroy(), so the session stays valid server-side, citing ASVS-7.4.1.
