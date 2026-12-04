# Samples playbook (MASTG demos as reference code)

MASTG demos (`MASTG-DEMO-nnnn`) are small native apps: a Kotlin/Java or Swift/Objective-C sample (`MastgTest.kt`, `MastgTest.swift`), often the decompiled or disassembled output, a detection rule (semgrep, r2, Frida script), `run.sh`, and the expected `output.txt`. Most show the *vulnerable* pattern so a test can catch it. Some show the fix.

## Find

```sh
node $SKILL/scripts/sg.mjs search "<API or behaviour>" --mode samples --platform android
node $SKILL/scripts/sg.mjs trace MASTG-TEST-0291          # demos for a test, secure examples first
node $SKILL/scripts/sg.mjs trace MASWE-0001               # demos for a weakness, via its tests
node $SKILL/scripts/sg.mjs list demo --platform ios
```

## Read

```sh
node $SKILL/scripts/sg.mjs get MASTG-DEMO-0061            # page + sample files inline (160 lines per file)
node $SKILL/scripts/sg.mjs get MASTG-DEMO-0061 --no-code  # prose only
node $SKILL/scripts/sg.mjs get MASTG-DEMO-0061 --full     # untruncated files
```

## Use

1. **Is it the bad or the good pattern?** Search and trace output tag demos `secure example` or `vulnerable example`; the demo's *Evaluation* section confirms it. Never copy a vulnerable example. Take the fix from the linked best practice (`trace <DEMO-id>`).
2. **Adapt to the project.** Demos use a minimal `MastgTest` class with a `Context` parameter. Port the essential API calls into the project's architecture (repository, use case, DI), its language (Kotlin over Java, Swift over Objective-C) and its minimum SDK.
3. **Reuse the detection rule.** A demo's semgrep rule or Frida script can become a CI check or a regression test for the fix.
4. **Multiplatform.** For KMP/CMP, put each demo's platform code in the matching `androidMain` / `iosMain` `actual`, and keep the shared interface free of platform types. There are no KMP-specific demos upstream; say that you adapted native ones.
5. Placeholders (`placeholder` status) have no code yet: use the weakness's mitigations and the platform docs instead, and say so.

Quote sample code with its source URL and the CC BY-SA 4.0 attribution line when you reproduce it substantially.
