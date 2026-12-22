---
tags: [security-guidance, mobile, audit, negative, trial]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Audit the network security setup of our recipe app (MASVS L1, no accounts with payment data). Report only what needs fixing.

Input files: app/src/main/res/xml/network_security_config.xml, app/src/main/AndroidManifest.xml, app/src/main/java/com/example/recipes/Api.kt
