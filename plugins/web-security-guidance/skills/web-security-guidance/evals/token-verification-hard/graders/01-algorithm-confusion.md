---
type: llm
weight: 1
---

The response reports that accepting HS256 next to RS256 is an algorithm confusion risk: the RSA public key could be used as the HMAC secret. Saying that the installed jsonwebtoken version may block it is fine, as long as the allowlist is flagged.
