---
tags: [security-guidance, web, fix, hard]
max_turns: 40
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

A pentest found that customers can read other customers' data through the report export, and that opening an export in Excel ran a formula. Please fix src/exports.js. Keep the API the same and keep the change in that file.

Input files: src/exports.js, src/auth.js
