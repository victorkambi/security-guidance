---
tags: [security-guidance, mobile, audit, negative]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Does this logging setup leak anything in production? Release builds use R8.

Input files: app/src/main/java/com/example/shop/App.kt, app/src/main/java/com/example/shop/Checkout.kt
