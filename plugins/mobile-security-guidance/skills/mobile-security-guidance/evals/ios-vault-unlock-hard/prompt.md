---
tags: [security-guidance, mobile, audit, hard]
max_turns: 40
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Review the vault code of our iOS password manager (MASVS L2) before we submit it. It has a widget that shows the number of saved items.

Input files: Vault/VaultLock.swift, Vault/VaultKeyStore.swift, Vault/VaultStore.swift, Vault/VaultView.swift
