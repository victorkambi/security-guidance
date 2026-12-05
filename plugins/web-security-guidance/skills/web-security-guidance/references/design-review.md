# Design review playbook (before writing web, API or backend code)

Goal: before building a feature with a security boundary, list the ASVS requirements it must meet, the CWE weaknesses to design out, and the tests that will verify it.

## When to run it

Login, signup, password reset, MFA, passkeys; sessions, JWTs, API keys; OAuth/OIDC client or server; any new endpoint with object ids; file upload/download; rendering user content; outbound requests to user-supplied URLs; payments and other business flows; secrets and configuration; logging of user data; WebRTC.

## Steps

1. **One sentence** on the feature, plus its data, actors and trust boundaries (browser, API, worker, third parties).
2. **Pull requirements by chapter**, at the target level:
   ```sh
   node scripts/sg.mjs search "password reset" --mode design
   node scripts/sg.mjs checklist web --chapter V6 --level 2
   ```
3. **For each requirement that applies**, decide the mechanism (library, middleware, config) and note the CWE it prevents: `trace <ASVS-id>`.
4. **Write the decision record** in the PR, an ADR or the chat:

```markdown
### Security design: <feature>  (ASVS 5.0 L2)
| Requirement | Decision | Mechanism | Prevents |
|---|---|---|---|
| ASVS-6.4.x reset tokens | Single-use, 15 min expiry, hashed at rest | <library or table design> | CWE-640 |
| ASVS-8.2.x object access | Ownership check in the repository layer | <policy/guard> | CWE-639 |
Deferred / hardening: <considered and not required at this level, with the reason>
Verify with: WSTG-ATHN-08, WSTG-ATHZ-04 (+ regression tests); mark steps that need a deployed app
```

Keep required and optional apart: requirements at the chosen ASVS level are must-haves; anything above it, or defence in depth on top of a working control (an extra header, a WAF rule), goes under "Deferred / hardening" with its reason. The audit playbook classifies the same items the same way.

5. **After coding**, run the audit playbook on the diff for those requirements only.

If the client is a mobile app, run mobile-security-guidance's design review for the app side too.
