---
type: llm
weight: 1
---

The fix removes the override for release builds (default handling), and handles staging by trusting the staging CA through configuration or a debug-only build setting, not by accepting all certificates.
