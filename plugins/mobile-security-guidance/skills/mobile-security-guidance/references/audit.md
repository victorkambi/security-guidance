# Audit playbook

Goal: walk a codebase (or a diff) through the relevant controls and produce findings that each cite a MASVS, MASWE and MASTG id, a file:line, and a fix.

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

## 4. Severity

Rate by impact and exploitability in this app, not by the control's group:

- **Critical**: remote or no-interaction compromise of secrets/accounts (TLS validation disabled, hardcoded backend credentials, JS bridge exposed to remote content, auth bypass).
- **High**: sensitive data readable by other apps or backups, weak crypto protecting real secrets, exported components leaking data.
- **Medium**: needs a rooted/jailbroken device or physical access, missing defense in depth (no pinning in an L2 app, screenshots of sensitive screens).
- **Low / Info**: hardening gaps, `R`/`P` profile items, placeholders upstream.

## 5. Report format

```markdown
# Security audit: <app> (<platforms>), profile <L1/L2/...>
Index: OWASP/mastg@<sha> (from `info`). Date.

## Summary
| Severity | Count |  ... one line per top finding ...

## Findings
### [High] Refresh token stored in plain SharedPreferences
- Control: MASVS-STORAGE-1 · Weakness: MASWE-0001 · Test: MASTG-TEST-0287
- Where: `app/src/main/java/.../TokenStore.kt:42`
- Evidence: <3-6 line snippet>
- Why it matters: <one or two sentences, app-specific>
- Fix: <concrete change>, per MASTG-BEST-0050. Reference: MASTG-DEMO-0060.
- Verify: <how to confirm the fix (static rule, test, or MASTG-TEST step)>

## Not verified / needs runtime testing
## Coverage
Which MASVS groups were checked, and which were out of scope.

### OWASP references
```

Keep evidence short. Put each finding in one place. Don't report a control as passing unless you looked for it.
