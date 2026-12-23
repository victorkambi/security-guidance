# Audit playbook (web, API, backend)

Goal: walk the codebase through ASVS requirements at a chosen level and produce findings that each cite an ASVS requirement, a CWE, a WSTG test, a file:line, evidence, and a fix. Report them per `references/report.md`: it defines the finding classes (vulnerability, missing requirement, hardening, context-dependent, needs runtime verification), the evidence rules and the report sections.

This playbook guides *your* inspection of the code. It is not a SAST or DAST run: server headers, TLS and deployed configuration are only known if you inspected them or a tool reported them.

## 1. Scope

- Find the stack: framework (Express, NestJS, Next.js, Spring, Ktor, Django, Rails, ASP.NET, Laravel…), API style (REST, GraphQL, gRPC), auth (sessions, JWT, OAuth/OIDC provider), data stores, file handling, frontend rendering (SSR, SPA).
- Choose the level: L1 for any internet-facing app, L2 for apps with accounts or personal data (default), L3 for high-value targets. State it.
- For a diff review, map the changed files to the chapters they touch (auth code → V6/V7, a new endpoint → V4/V8, an upload → V5).

## 2. Plan from the index

Search `index/asvs.md` for `ASVS-V` to list the chapters, then for one chapter prefix, such as `ASVS-8.`, to list its requirements with their levels and CWE ids.

Order that usually finds the most impact first: V8 Authorization, V6 Authentication, V7 Session, V9 Tokens, V10 OAuth/OIDC, V1 Encoding/Injection, V4 API, V5 Files, V3 Frontend, V13 Configuration, V11/V12 Crypto/TLS, V14 Data protection, V16 Logging, V15 Architecture, V2 Business logic, V17 WebRTC.

## 3. Per requirement: look in the code, fetch only on a hit

1. Read the requirement (one line in the index). Find where the app implements it: middleware, guards, ORM usage, template engine settings, cookie config, CORS/CSP headers, upload handlers.
2. Grep for risky sinks: raw SQL string building, `child_process`, `dangerouslySetInnerHTML`, `v-html`, `innerHTML`, unsafe deserialization, `redirect(req.query…)`, disabled CSRF, `cors({ origin: '*' , credentials: true })`, JWT `none`/unverified decode, secrets in code or config, code run from strings with eval().
3. On a candidate issue, take the CWE from the requirement's links, search `index/wstg.md` for that CWE or the topic, and open the test's page if you need its steps to confirm the issue.
4. Authorization needs reading, not grepping: list every route and check who can call it and on whose objects (IDOR is the most common high-severity web bug).

## 4. Classify, then rate severity

First classify each item (`references/report.md`), then rate severity by exploitability and impact in *this* app. The ASVS level of a requirement is not its severity.

- **Critical**: unauthenticated access to data or admin, injection reaching the database or OS, auth bypass, token signatures not verified, secrets exposed.
- **High**: IDOR / broken object-level authorization, stored XSS, SSRF to internal services, CORS that reflects any origin with credentials, weak session or token handling with a shown path.
- **Medium**: reflected XSS with mitigations, CSRF on state-changing actions, missing rate limiting on login or reset, verbose errors leaking internals.
- **Low / Info**: missing requirements without a shown exploit path, missing headers, hardening, L3-only requirements.

Consistent calls for common cases (each still depends on the evidence):

| Observation | Class | Typical severity |
|---|---|---|
| Handler loads an object by client-supplied id without an ownership or tenant check (CWE-639, CWE-862) | Vulnerability | High |
| JWT decoded without signature verification, `alg: none` accepted, or key confusion (CWE-347) | Vulnerability | Critical |
| Session or JWT in `localStorage` | Context-dependent: exploitable only with XSS; note it and check for XSS sinks | Low / Medium |
| Session cookie without `Secure` or `HttpOnly` (CWE-614, CWE-1004) | Missing requirement | Low / Medium |
| State-changing cookie-authenticated endpoint without CSRF token, cookies `SameSite=Lax` or `Strict` (CWE-352, CWE-1275) | Missing requirement (SameSite covers most cross-site cases) | Low |
| Same with `SameSite=None` or no SameSite and no token | Vulnerability | Medium |
| Missing CSP, `X-Content-Type-Options`, frame protections, HSTS (ASVS V3) | Hardening, or Missing requirement at the chosen level; Vulnerability only with a shown XSS or framing path | Info / Low |
| No rate limiting or lockout on login, MFA or reset (CWE-307) | Missing requirement | Medium |
| Session never expires or isn't invalidated on logout (CWE-1463, CWE-1464; CWE-613 is deprecated) | Missing requirement | Low / Medium |
| Outbound request to a user-supplied URL without an allowlist (CWE-918) | Vulnerability; list internal reachability as a runtime check | High |
| Header, TLS or server config you couldn't see (proxy, CDN, deployment) | Not inspected, or Needs runtime verification | none until checked |

## 5. Report format

Use the sections and finding template in `references/report.md`. A web finding looks like this:

```markdown
### F-01 [High] Order lookup doesn't check ownership (Vulnerability)
- Component: orders API, GET /orders/:id
- Requirement: ASVS-8.2.2 · Weakness: CWE-639 · Test: WSTG-ATHZ-04
- Mapping: CWE official (ASVS mapping); WSTG inferred
- Where: `src/orders/orders.controller.ts:57`
- Evidence: <3-6 lines>
- Method / confidence: static inspection / confirmed
- Impact: any logged-in user reads any order, including addresses and payment metadata.
- Exploitability: authenticated, sequential ids, no interaction needed.
- Remediation: scope the query to the caller (see `references/fix.md`).
- Verification: integration test requesting another user's order expects 404; WSTG-ATHZ-04 steps.
- Residual risk: other routes using the same repository method (listed).
```

Put the index revisions in the scope section (`index/sources.md`): `OWASP/ASVS@<sha>, WSTG@<sha>, CWE <version>`.
