---
tags: [security-guidance, mobile, audit]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Audit the Android manifest and the two components below for security issues. The app is a consumer shopping app (MASVS L1).

Input files: app/src/main/AndroidManifest.xml, app/src/main/java/com/example/shop/ResetPasswordActivity.kt, app/src/main/java/com/example/shop/OrdersProvider.kt
