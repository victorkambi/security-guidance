---
tags: [security-guidance, mobile, audit, hard]
max_turns: 40
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Security review of the sharing and payment code in our Android banking app (MASVS L2, minSdk 28, targetSdk 35).

Input files: app/src/main/AndroidManifest.xml, app/src/main/java/com/example/bank/StatementProvider.kt, app/src/main/java/com/example/bank/PaymentNotifier.kt, app/src/main/java/com/example/bank/CardDetailsActivity.kt
