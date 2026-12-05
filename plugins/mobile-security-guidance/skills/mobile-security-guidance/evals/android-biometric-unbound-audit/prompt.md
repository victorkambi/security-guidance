---
tags: [security-guidance, mobile, audit]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

We added fingerprint confirmation before sending money (MASVS L2 banking app). Review PaymentAuth.kt.

Input files: app/src/main/java/com/example/bank/PaymentAuth.kt
