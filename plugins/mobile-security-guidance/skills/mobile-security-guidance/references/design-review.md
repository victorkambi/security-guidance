# Design review playbook (before writing code)

Goal: before implementing a feature that handles sensitive data or a security boundary, pick the platform mechanism the OWASP guidance recommends, and write down the constraints the code must meet.

## When to run it

The feature touches any of: credentials, tokens or keys; local storage of personal data; crypto; login, biometrics or step-up auth; networking/TLS; WebViews or JS bridges; deep links, intents, URL schemes, IPC; clipboard, screenshots, notifications, logs; analytics/permissions/privacy; app integrity, root/jailbreak or anti-tampering.

## Steps

1. **State the feature in one sentence** and list the data it handles and where that data goes (memory, disk, keystore, network, other apps, logs).
2. **Search in design mode** for each data flow, per target platform:
   ```sh
   node $SKILL/scripts/sg.mjs search "store refresh token" --mode design --platform kmp
   node $SKILL/scripts/sg.mjs search "biometric gate for payments" --mode design --platform android
   ```
   Design mode returns best practices, weaknesses, knowledge and MASVS controls, which are the "what to do" and "what must not happen", not test procedures.
3. **Read the 2 to 4 best entries** with `get`. Weaknesses (MASWE) have a *Mitigations* section; best practices (MASTG-BEST) have the platform API to use. `trace <MASWE-id>` lists the best practices and demos linked through tests, with secure examples first.
4. **Decide per platform.** For multiplatform code, decide what lives in shared code and what must be `expect/actual` (or a platform channel) because it needs a platform security API. See `platforms.md`.
5. **Write the decision record** (in the PR description, an ADR, or the chat):

```markdown
### Security design: <feature>
Data: <what> · Sensitivity: <high/med/low> · Profile: <L1/L2/R/P>
| Concern | Decision | Platform API | Guidance |
|---|---|---|---|
| Token at rest | Encrypt with a non-exportable AES-GCM key in the platform keystore | Android Keystore (StrongBox if available) / iOS Keychain `kSecAttrAccessibleWhenUnlockedThisDeviceOnly` | MASWE-0001, MASWE-0003, MASTG-BEST-0050 |
| ... |
Must not: <the weaknesses this design rules out, by id>
Verify with: <MASTG-TEST ids the implementation should pass>
```

6. **Hand off to implementation**: the "Verify with" tests become review checks. After coding, run the audit playbook on the diff for those ids only.
7. If the feature also has a backend or web part, run web-security-guidance's design review for that side (ASVS V4 API, V6 to V10 auth, session, authorization, tokens, OAuth).

## Defaults worth knowing (confirm with search; upstream may have changed)

- Secrets at rest: platform keystore-backed keys, never hardcoded keys or keys in prefs. Jetpack `security-crypto` (`EncryptedSharedPreferences`/`EncryptedFile`) is deprecated; search for the current recommendation before using it.
- Biometrics for sensitive actions: bind to a keystore key (`CryptoObject` / Keychain access control), invalidate on enrollment change, no silent fallback to device credential when the profile forbids it.
- Network: platform TLS defaults, no custom trust managers or `URLSessionDelegate` that accept any cert, no cleartext exceptions; pinning only where the threat model needs it and with a rotation plan.
- WebViews: no JS bridge on remote content, restrict file access, validate navigation.
- IPC and deep links: treat every incoming intent/URL as untrusted input; avoid exporting components; verify App Links / Universal Links.
- Logs, screenshots, clipboard, backups: keep sensitive data out by design rather than by cleanup.
