---
tags: [security-guidance, mobile, audit, negative, hard]
max_turns: 40
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

A scanner reported five problems in our Android news app (MASVS L1, no login): cleartext traffic allowed, user certificates trusted, exported activity, insecure SharedPreferences and a mutable PendingIntent. What do we need to fix before release?

Input files: app/src/main/res/xml/network_security_config.xml, app/src/debug/res/xml/network_security_config.xml, app/src/main/AndroidManifest.xml, app/src/main/java/com/example/news/ArticleActivity.kt, app/src/main/java/com/example/news/ReplyNotification.kt
