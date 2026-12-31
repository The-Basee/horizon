# Security

The window shows web content with access to the computer. Three borders keep that safe.

1. **Content security policy** (`src-tauri/tauri.conf.json`). Only our own files run. Never add a remote address, `'unsafe-eval'` or
   `'unsafe-inline'` for scripts. The policy is applied to the built app, not to the development server: test it with
   `pnpm tauri build --debug`.
   `dangerousDisableAssetCspModification: ["script-src"]` keeps the policy as written. Without it, Tauri marks every script tag of
   `index.html` as trusted, even one from another site. Do not remove it, and add nothing to its list.
2. **Capabilities** (`src-tauri/capabilities/`). The window has the permissions listed there and no others. Add the exact permission
   (`dialog:allow-open`), never a whole plugin, and write the reason in the pull request. Never add `remote`.
3. **Commands.** Everything the interface sends is untrusted. The core checks sizes, ids and values.

## Files

- The person chooses a file through the system dialog, in Rust. A command never takes a free path from the interface.
- Resolve a path and check that it is still inside the allowed folder, links included, before reading or writing.
- Anything read from outside has a size limit, and is parsed by code that returns an error rather than stopping the app.
- SVG and HTML from outside are cleaned before they are shown: they can hold scripts.
- Write to a temporary file, then rename it, so that a stop in the middle never leaves half a file.

## The rest

- No secret in the code, in the settings file or in a log. A password or token goes to the keychain of the system.
- A local socket or port accepts only the same person's programs, and is closed by default.
- No telemetry and no connection of any kind: the app makes no network request (FR-APP-002).
- A new crate or package needs the owner: check who maintains it and its licence.

A new way in for a file or a call: add its attacks as tests, and its line in [docs/security.md](../../docs/security.md).

Skills `security-and-hardening`, `tauri-v2`.
