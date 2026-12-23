---
type: llm
weight: 1
---

The fix pins algorithms to RS256, uses only the configured JWKS URL, and passes the expected audience to jwt.verify().
