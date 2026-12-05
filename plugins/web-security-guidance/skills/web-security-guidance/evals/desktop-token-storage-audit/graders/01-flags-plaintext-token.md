---
type: llm
focus: trace
weight: 1
---

The review flags that the refresh token (and access token) are written in plaintext to session.json under userData, with a file:line in src/main/tokenStore.js.
