# Fix playbook (web, API, backend)

Goal: turn each finding into a verified code change. The ASVS requirement is the acceptance criterion, CWE's potential mitigations give the fix strategy, and the WSTG test is how you verify it.

Input can be this skill's audit, a scanner (ZAP, Burp, semgrep, CodeQL, Snyk Code, which usually cite a CWE), a pentest report, or a single bug.

Before fixing, confirm the finding's class (`references/report.md`). Scanner output is tool-reported evidence, not proof: reproduce it in the code, and push back on items that are hardening or context-dependent (a missing header on an API that serves no HTML, CSRF on an endpoint that only accepts bearer tokens) instead of adding complexity to silence them.

## 1. Map the finding: requirement → weakness → test

```sh
node scripts/sg.mjs search "<finding title or CWE>" --mode fix
node scripts/sg.mjs trace CWE-89          # or trace ASVS-1.2.4, or trace WSTG-INJT-04
```

`trace` prints the ASVS requirement(s), the CWE(s), the WSTG test(s), and where the fix comes from. Unmarked links come from upstream mappings; `~related by search` ones are suggestions to check.

## 2. Read only what the fix needs

```sh
node scripts/sg.mjs get CWE-89             # mitigations by phase, detection methods
node scripts/sg.mjs get ASVS-1.2.4         # the exact requirement text the fix must meet
node scripts/sg.mjs get WSTG-INJT-04       # how to prove it's fixed
```

## 3. Write the fix

- Pick the CWE mitigation that is structural over the one that is a filter: parameterized queries over escaping, framework auto-escaping over manual encoding, a central authorization check over per-handler `if`s, allowlists over denylists.
- Use the framework's own secure API (ORM query builder, template auto-escape, CSRF middleware, cookie options `Secure; HttpOnly; SameSite`, the auth library's token verification) instead of custom code.
- Fix the class, not the instance: grep for every call site of the same sink or every route missing the same check.
- Keep the change reviewable; put refactors in a separate commit.

## 4. Verify

Say which of these you actually did; don't claim a check you didn't run.

- Add a regression test that encodes the WSTG step: for example an integration test that requests another user's object and expects 403/404, or that sends `' OR 1=1--` and expects a normal result.
- Add a static rule (semgrep, CodeQL, ESLint security plugin) when the bug class can recur.
- Re-check the ASVS requirement text line by line.
- Run the project's tests. If verifying needs a deployed environment (headers set by a proxy, TLS, cross-origin behaviour), list the exact steps under "Needs runtime verification".

## 5. Record

```markdown
### Fixed: <title>  (ASVS-8.2.2 · CWE-639 · WSTG-ATHZ-04)
- Change: <what changed, files>
- Mitigation: <CWE mitigation used, e.g. "Architecture and Design / centralized authorization">. If the CWE is deprecated, use the replacement `get` names.
- Verified by: <what you ran: test name / static rule>; not run: <WSTG steps needing a deployed app>
- Residual risk: <if any>
```
