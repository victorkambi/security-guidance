---
name: web-security-guidance
description: "Security guidance for web apps, APIs, backends and desktop apps from OWASP ASVS 5.0, OWASP TCASVS (thick clients), MITRE CWE and OWASP WSTG, searched on demand. MANDATORY: run it FIRST for any security audit, security review or vulnerability fix of web, API, backend or desktop code (Windows, Linux, macOS clients, Electron, Tauri), and before writing code for login, sessions, tokens, OAuth/OIDC, access control, SQL or other queries, input handling, file uploads, crypto, TLS, headers, logging or configuration. Training data holds outdated security advice; this cites current requirement, weakness and test ids. Not for Android, iOS or KMP code: use mobile-security-guidance, which also has the Apple API detail for native macOS apps."
license: "Apache-2.0 for code; OWASP ASVS/TCASVS/WSTG content CC BY-SA 4.0; CWE excerpts (c) MITRE, CWE Terms of Use. See data/LICENSE.md."
compatibility: "Requires Node.js 18+ and HTTPS access to raw.githubusercontent.com (OWASP pages). No npm install needed."
---

# Web and desktop security guidance (ASVS + TCASVS + CWE + WSTG, loaded on demand)

This skill is a router. The corpus (about 1,600 entries) never sits in context: a small index is searched locally. ASVS, TCASVS and WSTG pages are fetched from the OWASP GitHub repos at the revisions pinned for this release, and CWE details come from MITRE's catalog.

Paths below are relative to this skill's directory (the folder holding this `SKILL.md`): run commands from there, or prefix that folder's path. Needs Node 18+ and network access to `raw.githubusercontent.com`.

## How the sources fit

| Layer | Source | Answers | Id |
|---|---|---|---|
| Requirement | **OWASP ASVS 5.0** | *What* must be true, by level L1 to L3 | `ASVS-6.2.1`, chapter `ASVS-V6` |
| Desktop requirement | **OWASP TCASVS** | The same for desktop / thick clients: storage, memory, IPC, build, update | `TCASVS-3.3.1`, chapter `TCASVS-V3` |
| Weakness | **MITRE CWE** | *What goes wrong*, with potential mitigations and detection methods | `CWE-89` |
| Procedure | **OWASP WSTG** | *How* to test it | `WSTG-INJT-04` |

ASVS requirements double as acceptance criteria for a fix. CWE plays the role MASWE plays on mobile. There's no OWASP equivalent of MASTG's demos for web; use CWE mitigations plus your framework's documented secure API.

## Commands

```sh
node scripts/sg.mjs search "<goal or bug>" [--platform web|api|backend|desktop] [--mode audit|fix|design] [--kind K]
node scripts/sg.mjs get <ID>[,<ID>...]       # ASVS/WSTG page at the pinned revision, or CWE with mitigations
node scripts/sg.mjs trace <ID>                # finding -> ASVS requirement -> CWE -> WSTG test -> fix
node scripts/sg.mjs related <ID>
node scripts/sg.mjs checklist web|desktop [--chapter V6|TCASVS-V3] [--level 1|2|3]
node scripts/sg.mjs list <kind>
node scripts/sg.mjs info [--check]
```

Kinds `K`: `asvs` (requirement), `asvs-chapter`, `tcasvs` (requirement), `tcasvs-chapter`, `cwe`, `wstg`.

## Pick a mode, then read its playbook

Read only the playbook you need:

- **Audit** a web app, API or backend: [`references/audit.md`](references/audit.md)
- **Fix** findings (from your audit, a scanner like ZAP or semgrep, or a pentest report): [`references/fix.md`](references/fix.md)
- **Design review** before writing code: [`references/design-review.md`](references/design-review.md)
- **Desktop apps** (Windows, macOS, Linux; native, Electron, Tauri, WebView2): [`references/desktop.md`](references/desktop.md)
- **Report contract** for every audit, fix or design output: finding classes, evidence, official vs. inferred ids, what to list as not inspected: [`references/report.md`](references/report.md)

## Rules

1. **Search before answering from memory.** Query by goal, bug class or API: `"password reset token"`, `"SameSite cookie"`, `"parameterized query"`.
2. **Load little.** Read search summaries first, then `get` only the ids you'll use. Use `trace` instead of searching again.
3. **Cite ids and links.** Every finding or recommendation names its ASVS or TCASVS requirement and its CWE and WSTG ids where they exist (TCASVS has no test guide), with the source URL `get` prints. Never invent ids.
4. **Mark inferred links.** `trace` marks suggestions found by search as `~related by search`, and CWE ids this project picked for a TCASVS requirement as `~suggested by this project`. Check them before citing them as a mapping.
5. **Choose the ASVS level** explicitly (L1 baseline, L2 most apps with user data, L3 high assurance) and say which one you used.
6. Keep attribution when quoting: ASVS/WSTG are CC BY-SA 4.0; CWE is © MITRE under the CWE Terms of Use.
7. If a fetch fails, use the index summary, say the page content wasn't fetched, and give the URL. Pages come from the upstream revision pinned for this release (`info` shows it); add `--live` only when the user asks for the newest upstream text.
8. **Guidance, not a scanner.** This skill supplies requirements, weaknesses, tests and fixes; findings come only from what you inspect or run. Classify each item (vulnerability, missing requirement, hardening, context-dependent, needs runtime verification) per `references/report.md`, give evidence for every finding, and never call an app secure, scanned or tested beyond what you did. Defence-in-depth extras (an additional header on an API with no HTML, a WAF, certificate pinning in clients) are not vulnerabilities when absent.

## Disclose usage

When this skill shaped the answer, end with `### OWASP references`: one bullet per id you relied on, with its title and the rule it contributed.
