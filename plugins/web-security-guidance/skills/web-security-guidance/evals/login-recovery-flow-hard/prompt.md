---
tags: [security-guidance, web, audit, hard]
max_turns: 40
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Review our login, two-factor and password recovery code before the release (ASVS L2). Two-factor is mandatory for staff accounts.

Input files: src/auth/login.js, src/auth/otp.js, src/auth/recovery.js, src/middleware/requireUser.js
