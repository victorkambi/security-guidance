# Platform mapping

MASVS/MASTG cover Android and iOS. Other targets reuse that material, and their web, API and backend parts belong to web-security-guidance (ASVS, CWE, WSTG). The `--platform` flag already applies this mapping to search and checklists; this page explains it so you can state it in reports.

| Target | Index content used | Notes |
|---|---|---|
| `android` | android + generic MASTG, MASWE, MASVS | Native coverage |
| `ios` | ios + generic MASTG, MASWE, MASVS | Native coverage |
| `kmp`, `cmp` | android + ios + generic | See KMP below |
| `flutter`, `react-native` | android + ios + generic | Also audit the plugin/bridge layer and the JS/Dart bundle (secrets, debug flags, OTA updates) |
| `macos` | ios + generic | Adapted. See macOS below |
| `desktop` | generic MASVS controls | Fallback. Requirements come from OWASP TCASVS in web-security-guidance `checklist desktop` |

Mobile apps also have a backend: audit it with web-security-guidance (ASVS), mainly V4 API, V6 Authentication, V7 Session, V8 Authorization, V9 Tokens, V10 OAuth/OIDC.

## KMP / Compose Multiplatform

- Security mechanisms are platform APIs, so they belong in `expect/actual` (or an interface with platform implementations), not in `commonMain`. Typical split: `SecureStore`, `KeyProvider`, `BiometricGate`, `HttpClientFactory` (TLS/pinning config), `ScreenSecurity` (FLAG_SECURE / iOS snapshot redaction).
- Audit both `androidMain` and `iosMain` against their native tests. A shared abstraction can hide an insecure `actual` on one side.
- Ktor: check each engine's TLS config (OkHttp `CertificatePinner`/`HostnameVerifier` on Android, Darwin `handleChallenge` on iOS); a permissive challenge handler is the same weakness as an accept-all `URLSessionDelegate`.
- Shared storage libraries (multiplatform-settings, DataStore KMP, SQLDelight, Room KMP) are not encrypted by default. Map them to MASWE-0001/0002.
- Compose Multiplatform UI: screenshot protection and secure text input are still per platform.

## macOS

MASTG has no macOS chapter. The Apple frameworks are shared with iOS, so most iOS guidance applies directly: Keychain (with `kSecUseDataProtectionKeychain`), ATS, CryptoKit/CommonCrypto, LocalAuthentication, URLSession trust evaluation, WKWebView.

Differences to call out: no jailbreak model (the user is often admin), so local attacker assumptions change; App Sandbox entitlements and the hardened runtime replace the iOS sandbox guarantees; code signing + notarization for integrity; XPC services and Apple events for IPC; files outside the container are readable by other user processes. Skip iOS-only items such as app extensions' keyboard rules or jailbreak detection, or reword them.

For requirement ids, macOS is a desktop platform: cite OWASP TCASVS (web-security-guidance `checklist desktop`) and use the iOS material here for implementation and test detail.

## Desktop (Windows, macOS, Linux: Electron, Tauri, Qt, JVM, .NET, native)

OWASP's desktop standard is TCASVS (Thick Client ASVS, an Incubator project in the ASVS 5.0 format). It lives in web-security-guidance: `checklist desktop` there lists its requirements (`TCASVS-3.3.1`) next to the ASVS chapters for the UI/web layer. TCASVS has no testing guide, so this skill stays useful as the fallback:

- The MASVS control set as the checklist skeleton when you need MASTG test procedures (storage, crypto, auth, network, platform/IPC, code, resilience, privacy), mapped to desktop mechanisms: OS keychain / Windows DPAPI / Credential Manager / libsecret for secrets; code signing and auto-update integrity for CODE-2/RESILIENCE; local sockets, named pipes, custom URL protocols and IPC for PLATFORM-1.
- web-security-guidance (ASVS) for the UI and web layer: V3 Web Frontend (Electron renderer, Tauri webview), V1 encoding, V5 files, V12 TLS, V13 config, V14 data protection, plus auth/session chapters if the app logs in.
- Electron specifics to check: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, a minimal `contextBridge` API, validated IPC senders, no `shell.openExternal` on untrusted URLs, a CSP, no remote content with privileged preload. Tauri: narrow `allowlist`/capabilities and scoped filesystem access.

Cite TCASVS ids for desktop findings. State in the report that test steps borrowed from MASTG are adapted.
