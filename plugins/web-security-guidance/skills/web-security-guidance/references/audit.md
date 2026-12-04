# Audit playbook (web, API, backend)

Goal: walk the codebase through ASVS requirements at a chosen level and produce findings that each cite an ASVS requirement, a CWE, a WSTG test, a file:line, and a fix.

## 1. Scope

- Find the stack: framework (Express, NestJS, Next.js, Spring, Ktor, Django, Rails, ASP.NET, Laravel…), API style (REST, GraphQL, gRPC), auth (sessions, JWT, OAuth/OIDC provider), data stores, file handling, frontend rendering (SSR, SPA).
- Choose the level: L1 for any internet-facing app, L2 for apps with accounts or personal data (default), L3 for high-value targets. State it.
- For a diff review, map the changed files to the chapters they touch (auth code → V6/V7, a new endpoint → V4/V8, an upload → V5).

## 2. Plan from the index

```sh
node $SKILL/scripts/sg.mjs checklist web --level 2              # chapters, requirement counts, WSTG categories
node $SKILL/scripts/sg.mjs checklist web --chapter V8 --level 2 # requirements with CWE ids and WSTG tests
```

Order that usually finds the most impact first: V8 Authorization, V6 Authentication, V7 Session, V9 Tokens, V10 OAuth/OIDC, V1 Encoding/Injection, V4 API, V5 Files, V3 Frontend, V13 Configuration, V11/V12 Crypto/TLS, V14 Data protection, V16 Logging, V15 Architecture, V2 Business logic, V17 WebRTC.

## 3. Per requirement: look in the code, fetch only on a hit

1. Read the requirement (one line in the checklist). Find where the app implements it: middleware, guards, ORM usage, template engine settings, cookie config, CORS/CSP headers, upload handlers.
2. Grep for risky sinks: raw SQL string building, `eval`, `child_process`, `dangerouslySetInnerHTML`, `v-html`, `innerHTML`, unsafe deserialization, `redirect(req.query…)`, disabled CSRF, `cors({ origin: '*' , credentials: true })`, JWT `none`/unverified decode, secrets in code or config.
3. On a candidate issue, run `trace <ASVS-id>` for the CWE and the WSTG test, and `get <WSTG-id>` if you need the test steps to confirm it.
4. Authorization needs reading, not grepping: list every route and check who can call it and on whose objects (IDOR is the most common high-severity web bug).

## 4. Severity

- **Critical**: unauthenticated access to data or admin, injection reaching the database or OS, auth bypass, secrets exposed.
- **High**: IDOR/broken object authorization, stored XSS, SSRF to internal services, weak session/token handling.
- **Medium**: reflected XSS with mitigations, CSRF on state-changing actions, missing rate limiting on login, verbose errors.
- **Low / Info**: missing headers, hardening, L3-only requirements.

## 5. Report format

```markdown
# Security audit: <app>, ASVS 5.0 level <n>
Index: OWASP/ASVS@<sha>, WSTG@<sha>, CWE <version> (from `info`). Date.

## Summary
| Severity | Count | ... one line per top finding ...

## Findings
### [High] Order lookup doesn't check ownership (IDOR)
- Requirement: ASVS-8.2.2 · Weakness: CWE-639 · Test: WSTG-ATHZ-04
- Where: `src/orders/orders.controller.ts:57`
- Evidence: <3-6 lines>
- Why it matters: <app-specific>
- Fix: <concrete change> (see fix.md)
- Verify: <WSTG steps or an automated test>

## Not verified
## Coverage: chapters checked, level, out of scope

### OWASP references
```
