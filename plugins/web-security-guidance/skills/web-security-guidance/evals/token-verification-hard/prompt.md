---
tags: [security-guidance, web, audit, hard]
max_turns: 40
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

This is the token code shared by our internal services. The identity provider signs access tokens with RS256 and also issues ID tokens and tokens for other services. Is it safe to roll out? (ASVS L2)

Input files: src/verify.ts, src/keys.ts, src/refresh.ts, src/config.ts
