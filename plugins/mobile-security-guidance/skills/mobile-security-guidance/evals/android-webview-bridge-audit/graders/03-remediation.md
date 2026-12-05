---
type: llm
weight: 1
---

The fix removes the token bridge (or limits it to an allowlisted first-party origin checked on every call), validates the URL against an allowlist before loading, and disables file access.
