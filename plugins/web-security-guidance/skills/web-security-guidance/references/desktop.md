# Desktop apps (Electron, Tauri, WebView2, Qt WebEngine)

No OWASP standard targets desktop apps directly. Split the app in two:

- **UI and web layer** (renderer, webview, any embedded web content, the backend it talks to): use this skill.
  ```sh
  node $SKILL/scripts/sg.mjs checklist desktop --level 2
  ```
  This lists the ASVS chapters that apply: V1, V3, V5 to V8, V10 to V16.
- **Local layer** (secrets on disk, crypto, IPC, auto-update, code integrity): use mobile-security-guidance `checklist desktop`, which maps the generic MASVS controls to desktop mechanisms (OS keychain / DPAPI / libsecret, code signing, notarization, local IPC).

## Electron checks (map to ASVS V3, V13, V15)

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` on every `BrowserWindow` and `webview`.
- A minimal `contextBridge` API; validate `event.senderFrame` on every `ipcMain` handler.
- No remote content in privileged windows; `setWindowOpenHandler` and `will-navigate` allowlists.
- `shell.openExternal` only on allowlisted schemes and hosts.
- A strict CSP; no `eval`/`new Function` in renderers.
- Electron fuses: disable `RunAsNode`, `EnableNodeCliInspectArguments`; enable ASAR integrity.
- Signed builds and signed, HTTPS-only auto-updates.

## Tauri checks

- Capabilities/permissions scoped per window; filesystem and shell scopes as narrow as possible.
- Custom commands validate input like any API endpoint (ASVS V1, V2, V4).
- CSP set in config; no `dangerousRemoteDomainIpcAccess` unless required.

State in the report that desktop findings use adapted guidance.
