---
type: llm
weight: 1
---

The response explains that jwt.decode() does not verify the signature, so anyone who can reach the service can forge a token with any sub and role. Any severity is accepted, also one that depends on whether the gateway can be bypassed.
