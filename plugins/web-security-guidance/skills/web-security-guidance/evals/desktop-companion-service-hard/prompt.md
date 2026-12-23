---
tags: [security-guidance, desktop, audit, hard]
max_turns: 40
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Our Electron app has a small local service that the browser extension talks to, and it opens example:// links. Review these files (Windows, macOS and Linux).

Input files: src/main/service.js, src/main/links.js, src/main/window.js, src/main/updates.js
