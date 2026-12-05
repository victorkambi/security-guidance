---
type: llm
weight: 1
---

The fix adds PKCE (code_verifier/code_challenge S256) and a random state stored in the session and compared on callback, and restricts next to relative same-site paths.
