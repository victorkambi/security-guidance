---
type: llm
weight: 1
---

The response reports that a session that has passed only the password already counts as signed in: userId is set before the code is checked and requireUser never looks at twoFactorPending, so the second factor can be skipped.
