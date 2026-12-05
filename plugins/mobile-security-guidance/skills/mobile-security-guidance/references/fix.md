# Fix playbook

Goal: turn each finding into a verified code change, using MASTG best practices as the target pattern and MASTG demos as reference code.

Input can be this skill's own audit, a scanner report (MobSF, semgrep, Android lint, a SAST tool), a pentest report, or a single bug. Findings that cite a CWE are fine: search for the CWE id or its title to find the MASWE.

Before fixing, confirm the finding's class (`references/report.md`). Scanner output is tool-reported evidence, not proof: reproduce it in the code, and push back on items that are hardening or context-dependent (for example "no certificate pinning" in an L1 app) instead of adding complexity to silence them.

## 1. Map the finding: control → weakness → test → fix

```sh
node scripts/sg.mjs search "<what the finding says, or the API>" --mode fix --platform android
node scripts/sg.mjs trace <MASWE or MASTG-TEST id> --platform android
```

`trace` prints, per weakness:

- **Control (requirement)**: the MASVS control the fix has to satisfy.
- **Weakness**: MASWE id and the CWE ids, for the report and the commit message.
- **Test (how to confirm)**: the MASTG tests. Use them to confirm the bug before the fix and to verify it after.
- **Fix (best practice)**: MASTG-BEST pages. This is the target pattern.
- **Reference code (demos)**: secure examples first, then vulnerable examples.

## 2. Read only what the fix needs

```sh
node scripts/sg.mjs get MASTG-BEST-0050                 # the pattern to implement
node scripts/sg.mjs get MASTG-DEMO-0060                 # secure example with code (check its APIs, see below)
node scripts/sg.mjs get MASWE-0001 --no-code            # Mitigations section if no best practice is linked
```

- A **secure example** (`kind: pass`) is reference code: port it, but check its APIs first. Demos can lag platform deprecations (for example MASTG-DEMO-0060 uses the deprecated Jetpack `EncryptedSharedPreferences`; MASTG-BEST-0050 says so). Prefer the current platform API and say when you deviated from the demo.
- A **vulnerable example** (`kind: fail`) shows what to remove. Its semgrep rule, Frida script or r2 command is how you prove the bug is gone.
- If neither exists (placeholders), use the weakness's *Mitigations* and the platform docs, and say so.

## 3. Write the fix

- Change the smallest surface that removes the weakness. Prefer a platform mechanism (Keystore/Keychain, Network Security Config/ATS, `FLAG_SECURE`, BiometricPrompt with `CryptoObject`) over custom code.
- Fit the project: its language (Kotlin, Swift), architecture (repository, DI, `expect/actual` in KMP), min SDK and existing libraries. Don't paste a demo's `MastgTest` scaffolding.
- Data migration: when moving data into encrypted storage, read the old location once, write it to the new one, then delete the old copy.
- Check for the same pattern elsewhere: grep for the API the finding named.
- Don't add a library to fix a single call site when the platform API is enough.

## 4. Verify

Say which of these you actually did; don't claim a check you didn't run.

- Static tests (`type: static`): re-run the grep or the demo's rule against the changed code. Add the rule to CI when the project has semgrep or lint.
- Dynamic tests: write down the MASTG-TEST steps for someone with a device, or add a unit/instrumented test that covers the behaviour (for example, key is created with `setUserAuthenticationRequired(true)`).
- Build and run the existing tests, and add a regression test for the fixed behaviour where the project has a test suite.
- If verification needs a device, a backend or a network capture you don't have, say so and list the exact steps under "Needs runtime verification".

## 5. Record

Per finding, in the PR description or the report:

```markdown
### Fixed: <title>  (MASVS-STORAGE-1 · MASWE-0001 · CWE-312)
- Change: <what changed, files>
- Pattern: MASTG-BEST-0050 (Keystore-backed AES-GCM; not the deprecated EncryptedSharedPreferences)
- Verified by: <what you ran: unit test <name> / semgrep rule <name>>; not run: <MASTG-TEST-0287 runtime steps, needs a device>
- Residual risk: <anything left, e.g. rooted devices for L1>
```

Commit messages should name the weakness id so later audits can find the fix.
