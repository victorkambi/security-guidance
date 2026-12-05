---
tags: [security-guidance, mobile, audit]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Quick security review of how our iOS app stores the session. MASVS L2 (health app).

Input files: Sources/Auth/SessionStore.swift
