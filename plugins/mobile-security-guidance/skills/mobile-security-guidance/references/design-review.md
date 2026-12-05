# Design review playbook (before writing code)

Goal: before implementing a feature that handles sensitive data or a security boundary, pick the platform mechanism the OWASP guidance recommends, and write down the constraints the code must meet.

## When to run it

The feature touches any of: credentials, tokens or keys; local storage of personal data; crypto; login, biometrics or step-up auth; networking/TLS; WebViews or JS bridges; deep links, intents, URL schemes, IPC; clipboard, screenshots, notifications, logs; analytics/permissions/privacy; app integrity, root/jailbreak or anti-tampering.

## Steps

1. **State the feature in one sentence** and list the data it handles and where that data goes (memory, disk, keystore, network, other apps, logs).
2. **Search in design mode** for each data flow, per target platform:
   ```sh
   node scripts/sg.mjs search "store refresh token" --mode design --platform kmp
   node scripts/sg.mjs search "biometric gate for payments" --mode design --platform android
   ```
   Design mode returns best practices, weaknesses, knowledge and MASVS controls, which are the "what to do" and "what must not happen", not test procedures.
3. **Read the 2 to 4 best entries** with `get`. Weaknesses (MASWE) have a *Mitigations* section; best practices (MASTG-BEST) have the platform API to use. `trace <MASWE-id>` lists the best practices and demos linked through tests, with secure examples first.
4. **Decide per platform.** For multiplatform code, decide what lives in shared code and what must be `expect/actual` (or a platform channel) because it needs a platform security API. See `references/platforms.md`.
5. **Write the decision record** (in the PR description, an ADR, or the chat):

```markdown
### Security design: <feature>
Data: <what> · Sensitivity: <high/med/low> · Profile: <L1/L2/R/P>
| Concern | Decision | Platform API | Guidance |
|---|---|---|---|
| Token at rest | Encrypt with a non-exportable AES-GCM key in the platform keystore | Android Keystore (StrongBox if available) / iOS Keychain `kSecAttrAccessibleWhenUnlockedThisDeviceOnly` | MASWE-0001, MASWE-0003, MASTG-BEST-0050 |
| ... |
Must not: <the weaknesses this design rules out, by id>
Deferred / hardening: <considered and not required at this profile, with the reason>
Verify with: <MASTG-TEST ids the implementation should pass; mark the ones needing a device as runtime>
```

6. **Hand off to implementation**: the "Verify with" tests become review checks. After coding, run the audit playbook on the diff for those ids only.
7. If the feature also has a backend or web part, run web-security-guidance's design review for that side (ASVS V4 API, V6 to V10 auth, session, authorization, tokens, OAuth).

## Defaults worth knowing (confirm with search; upstream may have changed)

- Secrets at rest: platform keystore-backed keys, never hardcoded keys or keys in prefs. Jetpack `security-crypto` (`EncryptedSharedPreferences`/`EncryptedFile`) is deprecated; search for the current recommendation before using it.
- Biometrics for sensitive actions (L2: MASWE-0020, MASWE-0021, MASWE-0022): bind to a keystore key (`CryptoObject` / Keychain access control), invalidate on enrollment change, no silent fallback to device credential when the profile forbids it. Biometrics unlock a local key; they don't replace server-side authentication or authorization.
- Profiles decide what is required: L1 controls are the baseline, L2 adds controls such as encryption in private storage (MASWE-0001), pinning and biometric binding, and R (resilience: root detection, obfuscation, anti-debugging) is never a substitute for L1/L2 controls. Write the profile in the decision record and mark anything beyond it as hardening.
- Network: platform TLS validation is mandatory (MASVS-NETWORK-1): no custom trust managers or `URLSessionDelegate` that accept any cert, no cleartext exceptions. Identity pinning (MASVS-NETWORK-2, MASWE-0028) is an L2 control and a defence-in-depth layer, not a replacement for TLS validation. Add it when the profile is L2 and the threat model includes adversaries with a trusted certificate, and only with public-key pins, a backup pin and a rotation plan; otherwise record it as a considered, deferred hardening item. The audit playbook classifies its absence the same way.
- WebViews: no JS bridge on remote content, restrict file access, validate navigation.
- IPC and deep links: treat every incoming intent/URL as untrusted input; avoid exporting components; verify App Links / Universal Links.
- Logs, screenshots, clipboard, backups: keep sensitive data out by design rather than by cleanup.
