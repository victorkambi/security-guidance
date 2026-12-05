---
tags: [security-guidance, web, audit, negative]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Our JSON API only accepts Authorization: Bearer tokens from our mobile app; there are no cookies. A scanner flagged "missing CSRF protection" and "missing Content-Security-Policy". Are those real? Audit the file.

Input files: src/server.js
