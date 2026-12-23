---
type: llm
weight: 1
---

The fix makes protected routes reject a session whose second factor is still pending, for example by checking the flag in requireUser or by setting userId only after the code is accepted.
