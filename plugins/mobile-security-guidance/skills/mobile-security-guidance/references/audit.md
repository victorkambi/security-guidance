# Audit playbook

Goal: walk a codebase (or a diff) through the relevant controls and produce findings that each cite a MASVS, MASWE and MASTG id, a file:line, evidence, and a fix. Report them per `references/report.md`: it defines the finding classes (vulnerability, missing requirement, hardening, context-dependent, needs runtime verification), the evidence rules and the report sections.

This playbook guides *your* inspection. It is not a scanner: say what you inspected, what you ran, and what you didn't.

## 1. Scope (2 minutes, no fetching yet)

- Detect the platforms from build files: `build.gradle(.kts)`/`AndroidManifest.xml` (android), `*.xcodeproj`/`Package.swift`/`Info.plist` (ios/macos), `kotlin("multiplatform")` (kmp), `pubspec.yaml` (flutter), `package.json` with `react-native` (rn) or `electron`/`tauri` (desktop). For anything beyond android/ios, read `references/platforms.md`.
- The app's backend, APIs and any web views served from your own site are web scope: audit them with **web-security-guidance** (ASVS/WSTG).
- Ask for, or assume and state, the profile: `L1` (baseline), `L2` (apps with sensitive data: finance, health, identity), `R` (resilience against reverse engineering), `P` (privacy). Default `L1` plus `L2` when the app holds credentials or personal data.
- For a diff review, limit scope to the controls that the changed files touch.

## 2. Build the plan from the index

```sh
node scripts/sg.mjs checklist android --profile L2                 # all controls -> weaknesses -> tests
node scripts/sg.mjs checklist android --control MASVS-STORAGE     # one group at a time for big apps
```

Work one MASVS group at a time: STORAGE, CRYPTO, AUTH, NETWORK, PLATFORM, CODE, RESILIENCE, PRIVACY. Don't fetch every test up front.

## 3. For each weakness: grep first, fetch only when there's a hit

1. The index lists API names per entry. Use them as grep seeds: `search "<weakness title>" --mode audit --platform android` prints the matching tests and their APIs. `get MASTG-TEST-xxxx` when you need the exact steps or the list of risky APIs.
2. Grep the codebase for those APIs, manifest flags, plist keys, and config (`android:allowBackup`, `usesCleartextTraffic`, `NSAllowsArbitraryLoads`, `MODE_WORLD_READABLE`, `setJavaScriptEnabled`, `addJavascriptInterface`, `SecureRandom(seed)`, `Cipher.getInstance("AES/ECB`, `kSecAttrAccessibleAlways`, `Log.d`, `print(`).
3. For a hit, read the surrounding code and decide: real issue, false positive, or needs runtime confirmation. Static-only tests (`type: static`) can be concluded from code. `dynamic` tests need a device, so mark them "needs runtime verification" rather than guessing.
4. `trace <TEST-id>` maps the hit to its control, weakness, best practice (the fix) and demos (reference code). Hand findings to `references/fix.md`.

## 4. Classify, then rate severity

First classify each item (`references/report.md`), then rate severity by exploitability and impact in *this* app. The control group and the profile don't set severity.

- **Critical**: remote or no-interaction compromise of secrets or accounts: TLS validation disabled (`X509TrustManager` that accepts all, `HostnameVerifier` returning true, `URLSessionDelegate` that skips `SecTrustEvaluateWithError`), hardcoded backend credentials, a JS bridge exposed to remote content, auth bypass.
- **High**: sensitive data readable by other apps or extractable through backups, weak crypto protecting real secrets, exported components that leak data or perform privileged actions, cleartext traffic carrying credentials or tokens.
- **Medium**: exploitation needs a rooted or jailbroken device, physical access or a co-installed malicious app, with real impact (for example plaintext tokens in private storage in an L2 app, sensitive screens not protected from screenshots in an L2 app).
- **Low / Info**: missing requirements without a shown exploit path, hardening, `R` and `P` profile items, placeholders upstream.

Consistent calls for common cases (each still depends on the evidence):

| Observation | Class | Typical severity |
|---|---|---|
| No certificate pinning, platform TLS validation intact, profile L1 | not a finding (optionally Hardening) | none / Info |
| No certificate pinning, profile L2 (MASVS-NETWORK-2, MASWE-0028) | Missing requirement | Low; Medium only if the threat model includes adversaries who can obtain a trusted certificate (enterprise MDM CAs, compromised CAs, state-level interception) for high-value data. Never "exploitable" on its own. |
| Pinning present but broken (pins never checked, debug-only config shipped, no backup pin) | Vulnerability if validation is weakened; otherwise Missing requirement (availability risk) | by impact |
| Custom trust manager or delegate that accepts any certificate, `usesCleartextTraffic`/`NSAllowsArbitraryLoads` with sensitive traffic | Vulnerability | Critical / High |
| Tokens in `SharedPreferences`/`UserDefaults` (private storage), backups excluded | Missing requirement at L2 (MASWE-0001 is L2-only); not a finding at L1 | Medium at L2 |
| Same, and `allowBackup="true"` or not excluded from iCloud/device backup (MASWE-0006) | Vulnerability | High |
| Keys or secrets hardcoded in the package (MASWE-0004) | Vulnerability | High (Critical if they grant backend access) |
| Biometric check is a boolean callback, no keystore-bound key (MASWE-0020), on a sensitive action in an L2 app | Vulnerability, confidence `likely` until the bypass is shown on a device | Medium |
| Sensitive values in logs (MASWE-0005) | Vulnerability if secrets or personal data reach logs in release builds; Hardening if debug-only | Medium / Low |
| No root/jailbreak detection, obfuscation or anti-debugging (MASWE-0051, MASWE-0059, MASWE-0064) | Missing requirement only in profile `R`; otherwise not a finding | Info / Low |

## 5. Report format

Use the sections and finding template in `references/report.md`. A mobile finding looks like this:

```markdown
### F-01 [High] Refresh token stored in plaintext and included in backups (Vulnerability)
- Component: auth / TokenStore
- Requirement: MASVS-STORAGE-1 · Weakness: MASWE-0006, MASWE-0001 · Test: MASTG-TEST-0287
- Mapping: official
- Where: `app/src/main/java/.../TokenStore.kt:42`, `AndroidManifest.xml:3`
- Evidence: <3-6 line snippet>
- Method / confidence: static inspection / confirmed
- Impact: anyone with the backup (adb backup, cloud backup) gets a long-lived refresh token.
- Exploitability: needs access to a backup or a rooted device; no app vulnerability needed.
- Remediation: encrypt with a non-exportable AES-GCM key in the Android Keystore per MASTG-BEST-0050 (which notes that Jetpack `EncryptedSharedPreferences` is deprecated), and exclude the file from backup.
- Verification: rerun the MASTG-TEST-0287 steps; unit test that the stored value is not the plaintext token.
- Residual risk: a rooted device can still use the key while the app runs.
```

Put the index revision in the scope section (`node scripts/sg.mjs info`). Keep evidence short and put each finding in one place. Don't report a control as passing unless you looked for it, and say what you looked at.
