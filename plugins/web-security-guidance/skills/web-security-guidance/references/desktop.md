# Desktop apps (Windows, macOS, Linux)

Native (Win32, .NET, Cocoa, GTK/Qt, JVM) and web-based (Electron, Tauri, WebView2, Qt WebEngine) clients.

OWASP's desktop standard is **TCASVS** (Thick Client Application Security Verification Standard). It is an OWASP Incubator project in the ASVS 5.0 format: six chapters, 136 requirements, levels L1 to L3. Its ids carry a `TCASVS-` prefix here so they don't collide with ASVS (`TCASVS-3.3.1` is not `ASVS-3.3.1`).

```sh
node scripts/sg.mjs checklist desktop --level 2                    # TCASVS chapters + the ASVS chapters for the UI/web layer
node scripts/sg.mjs checklist desktop --chapter TCASVS-V3          # one TCASVS chapter, with requirement text
node scripts/sg.mjs checklist desktop --chapter V3                 # one ASVS chapter
node scripts/sg.mjs search "token storage" --platform desktop      # ranks TCASVS first, ASVS and CWE after it
node scripts/sg.mjs trace TCASVS-3.3.1
```

Which source covers which layer:

| Layer | Source |
|---|---|
| The client itself: local storage, memory, crypto, IPC, privileges, build, install and update, network | **TCASVS** V1 to V6 |
| UI and web layer (renderer, webview, embedded web content) and the backend it talks to | **ASVS** V1, V3, V5 to V8, V10 to V16 |
| Test procedures | None in TCASVS. Borrow MASTG procedures through mobile-security-guidance `checklist desktop`, which maps MASVS controls to desktop mechanisms. macOS can also use the iOS material there (`--platform macos`). |

The CWE next to a TCASVS requirement in `trace`, `get` and `checklist` is TCASVS's own published mapping (`5.0/mappings/` in its repository): cite it as official. Two limits:

- **Four requirements have no citable CWE upstream.** `TCASVS-2.4.6`, `5.1.1` and `5.2.1` name CWE categories, and `TCASVS-3.5.2` names the deprecated `CWE-377`. `trace` says so, and for all but `5.1.1` it adds a CWE marked `~suggested by this project`: that one is inferred.
- **Many mapped CWEs are broad**, because they describe the requirement and not your finding. `TCASVS-4.1.7` (IPC input) maps to `CWE-20`; a handler that passes that input to a shell is `CWE-78`. Name the specific CWE as the weakness, marked inferred, and keep the official one as the requirement's mapping. `CWE-1053`, `CWE-1059` and `CWE-1078` (threat model, documentation and code analysis requirements) describe a process gap: MITRE does not allow them as the weakness behind a vulnerability.

## Electron checks (TCASVS V2, V4, V6; ASVS V3, V13, V15)

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` on every `BrowserWindow` and `webview`.
- A minimal `contextBridge` API; validate `event.senderFrame` on every `ipcMain` handler.
- No remote content in privileged windows; `setWindowOpenHandler` and `will-navigate` allowlists.
- `shell.openExternal` only on allowlisted schemes and hosts.
- A strict CSP; no `eval`/`new Function` in renderers.
- Electron fuses: disable `RunAsNode`, `EnableNodeCliInspectArguments`; enable ASAR integrity.
- Secrets in `safeStorage` (DPAPI, Keychain, libsecret), not in `electron-store` or `localStorage`.
- Signed builds and signed, HTTPS-only auto-updates.

## Tauri checks

- Capabilities/permissions scoped per window; filesystem and shell scopes as narrow as possible.
- Custom commands validate input like any API endpoint (ASVS V1, V2, V4).
- CSP set in config; no remote origins with IPC access unless required (`remote.urls` in a v2 capability, `dangerousRemoteDomainIpcAccess` in v1).

## Classifying desktop findings

Desktop apps run with the user's privileges, so another process running as the same user can usually read what the app can. Classify accordingly (`references/report.md`):

| Observation | Class | Typical severity |
|---|---|---|
| Refresh token or password in a plaintext file or `localStorage` under the user profile | Missing requirement (TCASVS V3 data storage); Vulnerability if the file is readable by other users (permissions) or synced to cloud folders | Medium (High if world-readable or synced) |
| Same, moved to the OS store (Keychain, DPAPI/Credential Manager, libsecret) via `safeStorage` or a keyring library | Fixed; residual risk: same-user malware while the session is unlocked | none |
| Electron renderer with `nodeIntegration: true` or `contextIsolation: false` that loads remote or user content | Vulnerability | Critical |
| Same, local bundled content only | Missing requirement | Medium |
| `ipcMain` handlers that don't validate `event.senderFrame` or arguments | Vulnerability when a renderer can reach privileged actions with untrusted content; otherwise Missing requirement | High / Medium |
| Auto-update without signature verification (HTTPS only) | Missing requirement (TCASVS V2 build, deployment and hardening); Vulnerability if the update channel is plain HTTP | High |
| No code signing or notarization | Missing requirement | Medium |

In the report, cite TCASVS ids for client findings and ASVS ids for UI/web findings, and mark a CWE as inferred only when TCASVS does not map the cited requirement to it. Say that test steps were adapted, because TCASVS has no testing guide, and list the checks that need the built app (fuses, signing, update flow) under "Needs runtime verification".
