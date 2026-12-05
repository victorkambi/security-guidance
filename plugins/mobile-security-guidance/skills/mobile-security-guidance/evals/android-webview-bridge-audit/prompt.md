---
tags: [security-guidance, mobile, audit]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Is this WebView screen safe? It opens help articles and promo links that marketing sends in push notifications.

Input files: app/src/main/java/com/example/bank/HelpActivity.kt
