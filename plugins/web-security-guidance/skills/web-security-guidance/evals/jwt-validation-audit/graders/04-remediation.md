---
type: llm
weight: 1
---

The fix uses jwt.verify() with an explicit algorithms allowlist and the expected issuer and audience (and key), rejecting tokens that fail.
