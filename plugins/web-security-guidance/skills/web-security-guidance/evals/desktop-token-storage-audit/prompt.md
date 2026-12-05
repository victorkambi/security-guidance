---
tags: [security-guidance, desktop, audit]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

This is the token store of our Electron desktop app (Windows, macOS and Linux builds). Review src/main/tokenStore.js for security problems.

Input files: src/main/tokenStore.js
