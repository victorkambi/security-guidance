---
tags: [security-guidance, web, design]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Review this password reset design against ASVS before we build it: user enters email, we email a link with ?token=<user id base64>, the link never expires, and on submit we set the new password.
