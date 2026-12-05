---
type: llm
weight: 1
---

The fix calls req.session.regenerate() on login, req.session.destroy() on logout, and adds an inactivity timeout (rolling) and an absolute lifetime appropriate for L2.
