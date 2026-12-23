---
tags: [security-guidance, web, fix]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Fix the SSRF our scanner reported in the webhook test endpoint.
Keep the change in that file.

Input files: src/webhooks.js
