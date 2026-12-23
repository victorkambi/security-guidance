# Report contract: classification, evidence and limits

Every audit, fix and design-review output from this skill follows the classification, evidence and reference rules below. The full list under "Report sections" is for audits; fixes and design reviews use the template in their own playbook, plus assumptions, what was not inspected, and the OWASP references. The platform playbooks (`references/audit.md`, `references/fix.md`) say what to look for. This file says how to report it so a reader can tell a proven vulnerability from a checklist gap.

## What this skill is, and isn't

This skill supplies structured security knowledge (requirements, weaknesses, test procedures, mitigations, reference code) and workflows for using it. It is **not** a scanner, a penetration test or a certification:

- It finds nothing by itself. Findings come from what you, the agent, actually inspect, and from any tools you actually run.
- A finding is only as strong as its evidence. Static reading of code can't confirm runtime behaviour, server configuration or device state.
- Never write that an app "is secure", "passed", or was "scanned" or "pentested" unless that happened in this session. Write "no issues found in the inspected scope" and name the scope.

Tools that complement it, when the project has them or the user asks: **Semgrep** and **CodeQL** (static analysis), **MobSF** (mobile static and dynamic analysis), **OWASP ZAP** (dynamic web testing), dependency scanners (**OSV-Scanner**, **Dependabot**, `npm audit`, OWASP **Dependency-Check**), and device or runtime testing (the MASTG techniques and tools, Frida, a proxy). Treat their output as *tool-reported* evidence: triage it, then map it with the index (see "Find entries" in `SKILL.md`). Don't add a tool to a project just to produce a report.

## Classify every item

Pick exactly one class per item. The class, not the checklist, decides whether it is a finding.

| Class | Use when | Severity |
|---|---|---|
| **Vulnerability** | The code you inspected lets a realistic attacker do something they shouldn't, and you can name the path (input, missing check, sink, impact). | By exploitability and impact, Critical to Low. |
| **Missing requirement** | A control the chosen level or profile requires is absent or wrong, but no exploit path is shown in this code. | Usually Low or Medium. Higher only when the gap leaves high-value data with no other protection; say why. |
| **Hardening** | Defence in depth beyond the chosen level, or an extra layer on top of a control that already works. | Info or Low. Never higher. |
| **Context-dependent** | Whether it matters depends on a fact you don't have (threat model, deployment, data sensitivity, server config). | State the assumption and the severity under each answer. |
| **Needs runtime verification** | Static evidence points at a problem, but confirming it needs the running app, a device, the server or a network capture. | Provisional; label it unconfirmed. |

Rules that keep the classes honest:

- The requirement's level or profile is not a severity. An L2 control that's missing is a missing requirement, not automatically a Medium vulnerability.
- Optional mechanisms are not universally mandatory. Absence of certificate pinning, root or jailbreak detection, obfuscation, anti-debugging or app-level payload encryption is never a vulnerability by itself: it is a missing requirement only when the chosen profile includes it (MASVS-NETWORK-2 for pinning at L2; the R profile for resilience), and hardening otherwise.
- A broken mandatory control is different from a missing optional one. Disabled TLS validation, a trust manager or delegate that accepts any certificate, or cleartext traffic carrying credentials is a vulnerability.
- Don't recommend a fix that adds more operational risk than it removes (for example pinning without a rotation and backup-pin plan, or forced re-authentication that breaks accessibility) without saying so.

## Evidence and method

Every finding states how it was established:

- **Method**: `static inspection` (you read the code or config), `automated scan` (tool, version, ruleset, and whether you reviewed the result), or `runtime verification` (what was run, where, and what was observed).
- **Evidence**: the exact `path:line` and a short snippet (3 to 6 lines), or the tool output line, or the runtime observation. No evidence, no finding: put the concern under "Needs runtime verification" or "Not inspected" instead.
- **Confidence**: `confirmed` (the evidence shows it), `likely` (the evidence strongly suggests it; say what's missing), or `unconfirmed`.

## References: official or inferred

- An id comes from an **official mapping** when the upstream project links it: MASWE to MASVS and CWE, MASTG to MASWE, ASVS's and TCASVS's published CWE mappings, CWE ids cited in WSTG.
- It is **inferred** when you matched it by searching, or when the index says "suggested by this project". Only the ids after `links:` are official, and a `WSTG category` link is this project's own map. Mark those `(inferred)` in the report.
- A deprecated CWE (tagged `deprecated` in the index) is not cited as the weakness for a new finding; use the replacement MITRE suggests that fits.
- Never invent ids. Every id you cite must come from an index entry you read in this session.

## Finding template

```markdown
### F-01 [High] <title> (Vulnerability)
- Component: <module, screen, endpoint or file group>
- Requirement: <MASVS/ASVS/TCASVS id> · Weakness: <MASWE/CWE id> · Test: <MASTG/WSTG id or "none (adapted)">
- Mapping: official | inferred (<which ids>)
- Where: `path/to/file.ext:42`
- Evidence: <3-6 line snippet, tool output or runtime observation>
- Method / confidence: static inspection / confirmed
- Impact: <what an attacker gains, in this app>
- Exploitability: <attacker position, preconditions (root, physical access, MITM with a trusted CA, user interaction), how likely>
- Remediation: <concrete change, platform API, file>
- Verification: <test, static rule, or the MASTG/WSTG procedure that shows it's fixed>
- Residual risk: <what remains after the fix>
```

Missing requirements, hardening and context-dependent items use the same fields, with `Impact` and `Exploitability` saying why they are not (yet) a vulnerability.

## Report sections

1. **Scope and method**: what was inspected (paths, commit), platforms, level or profile, which tools ran (with versions), what was not run.
2. **Assumptions**: threat model, deployment and data facts you assumed.
3. **Summary**: one row per item: id, severity, class, title.
4. **Findings**: vulnerabilities and missing requirements, highest severity first.
5. **Hardening and context-dependent items**.
6. **Needs runtime verification**: what to run, where, and what result would confirm or clear it.
7. **Not inspected / out of scope**: areas, files, components or layers you didn't look at, and why.
8. **Unsupported or adapted coverage**: platforms or layers where the standards don't apply directly (macOS and desktop from MASTG, TCASVS without a test guide), and what was adapted.
9. **Coverage**: per control group or chapter: `checked, no issue found (what was inspected)`, `checked, findings F-nn`, or `not checked`. Never mark a control as passing because it appears on the checklist.
10. **OWASP references**: one bullet per id relied on, with title, source URL, and `(inferred)` where applicable.
