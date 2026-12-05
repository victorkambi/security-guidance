---
tags: [security-guidance, mobile, fix]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Our pentest report says: "App Transport Security disabled globally (NSAllowsArbitraryLoads = YES)". Fix it in Info.plist. We only talk to api.example.com, which is HTTPS.

Input files: Info.plist
