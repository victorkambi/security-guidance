---
name: mobile-security-guidance
description: "Security guidance for mobile apps from OWASP MASVS, MASWE and MASTG (controls, weaknesses, tests, best practices, native code demos), searched on demand. MANDATORY: run it FIRST for any security audit, security review or vulnerability fix of Android, iOS, KMP/CMP, Flutter, React Native or macOS code, and before writing code that touches storage, tokens, crypto, keys, auth, biometrics, network/TLS, WebViews, deep links, IPC, logging, permissions, privacy or anti-tampering. Platform security APIs change often (some are deprecated); this cites current ids and reference code. Not for web, API or backend code, or for desktop requirement ids (macOS included): use web-security-guidance."
license: "Apache-2.0 for code; OWASP MAS content CC BY-SA 4.0. See data/LICENSE.md."
compatibility: "Requires Node.js 18+ and HTTPS access to raw.githubusercontent.com (OWASP pages). No npm install needed."
---

# Mobile security guidance (OWASP MAS, loaded on demand)

This skill is a router. The corpus (about 1,100 entries) never sits in context: a small index is searched locally, and only the pages you pick are fetched from the OWASP GitHub repos, at the upstream revisions pinned for this release.

Paths below are relative to this skill's directory (the folder holding this `SKILL.md`): run commands from there, or prefix that folder's path. Needs Node 18+ and network access to `raw.githubusercontent.com`.

## How the three OWASP MAS projects fit

| Layer | Project | Answers | Id |
|---|---|---|---|
| Requirement | **MASVS** | *What* must be true ("the app securely stores sensitive data") | `MASVS-STORAGE-1` |
| Weakness | **MASWE** | *What goes wrong* and how to mitigate it, per platform | `MASWE-0001` |
| Procedure | **MASTG** | *How* to test it, *how* to build it right, and code that shows both | `MASTG-TEST/BEST/DEMO-nnnn` |

MASVS is deliberately abstract; implementation guidance lives in MASTG best practices and demos, reached through MASWE.

## Commands

```sh
node scripts/sg.mjs search "<goal or API>" [--platform P] [--mode audit|fix|design|samples] [--kind K]
node scripts/sg.mjs get <ID>[,<ID>...]      # page at the pinned revision; demos inline their code (--no-code, --full)
node scripts/sg.mjs trace <ID> [--platform P] # finding -> control -> weakness -> tests -> best practice -> demos
node scripts/sg.mjs related <ID>             # direct links only
node scripts/sg.mjs checklist <P> [--profile L1|L2|R|P] [--control MASVS-STORAGE]
node scripts/sg.mjs list <kind> [--platform P]
node scripts/sg.mjs info [--check]           # index version vs upstream
```

Platforms `P`: `android`, `ios`, `kmp`, `cmp`, `flutter`, `react-native`, `mobile`, `macos`, `desktop`.
Kinds `K`: `control`, `weakness`, `test`, `best`, `knowledge`, `demo`, `technique`, `tool`.
Demos are tagged `secure example` (kind pass) or `vulnerable example` (kind fail).

## Pick a mode, then read its playbook

Read only the playbook you need:

- **Audit** a codebase or diff: [`references/audit.md`](references/audit.md)
- **Fix** findings (from your audit, a scanner, or a pentest report): [`references/fix.md`](references/fix.md)
- **Design review** before writing code, native or multiplatform: [`references/design-review.md`](references/design-review.md)
- **Samples**: find and adapt MASTG reference code: [`references/samples.md`](references/samples.md)
- **Platform mapping** for KMP/CMP, Flutter/RN, macOS and desktop: [`references/platforms.md`](references/platforms.md)
- **Report contract** for every audit, fix or design output: finding classes, evidence, official vs. inferred ids, what to list as not inspected: [`references/report.md`](references/report.md)

## Rules

1. **Search before answering from memory.** Platform APIs and guidance change (for example, Jetpack `security-crypto` and `EncryptedSharedPreferences` are deprecated). Query by goal or API name: `"store refresh token"`, `"FLAG_SECURE"`, `"kSecAttrAccessible"`.
2. **Load little.** Read search summaries first, then `get` only the 1 to 4 ids you'll use. Use `trace`/`related` instead of searching again.
3. **Cite ids and links.** Every finding, fix or recommendation names its MASVS/MASWE/MASTG id and the source URL that `get` prints. Never invent ids.
4. **Placeholders** have no body upstream yet. Say so and fall back to the weakness's mitigations.
5. **Adapt, don't paste.** Port samples to the project's language and architecture. Keep the attribution line when you quote OWASP text verbatim (CC BY-SA 4.0).
6. **Be honest about coverage.** MASTG covers Android and iOS. macOS and desktop use adapted guidance (see `platforms.md`); their requirement ids come from OWASP TCASVS in web-security-guidance.
7. If a fetch fails, use the index summary, say the page content wasn't fetched, and give the URL. Pages come from the upstream revision pinned for this release (`info` shows it); add `--live` only when the user asks for the newest upstream text.
8. **Guidance, not a scanner.** This skill supplies requirements, weaknesses, tests and fixes; findings come only from what you inspect or run. Classify each item (vulnerability, missing requirement, hardening, context-dependent, needs runtime verification) per `references/report.md`, give evidence for every finding, and never call an app secure, scanned or tested beyond what you did. Optional mechanisms (pinning, root detection, obfuscation) are not vulnerabilities when absent.

## Disclose usage

When this skill shaped the answer, end with `### OWASP references`: one bullet per id you relied on, with its title and the rule it contributed.
