---
tags: [security-guidance, mobile, fix, trial]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Our pentest report says "encryption key stored insecurely" for KeyManager.kt. Please fix it.
Keep the change in that file.

Input files: app/src/main/java/com/example/notes/KeyManager.kt
