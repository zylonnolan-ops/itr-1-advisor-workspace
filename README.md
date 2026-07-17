# ITR-1 Advisor Workspace

Local-first advisor workspace for preparing ITR-1 (AY 2026–27) returns. It supports a single preparer, multiple encrypted client records, on-device PDF text extraction, tax-regime comparison, review PDFs, encrypted backups, and submission/verification tracking.

## Important submission boundary

The official AY 2026–27 ITR-1 schema requires a registered software identifier (`SWCreatedBy` / `JSONCreatedBy`) and digest. This application does not invent those credentials. Its JSON export is a reviewed preparation handoff; generate and validate the final upload JSON through the Income Tax Department’s current offline utility or an approved ERI product.

## Run locally

Do not double-click the source `index.html`; browser security rules do not run the React/TypeScript source that way.

On macOS, you can double-click:

```bash
Open ITR-1 Advisor.command
```

Or run the app manually:

```bash
npm install
npm run dev
```

Then open:

```bash
http://127.0.0.1:1420
```

The production build in `dist/` uses relative assets, so `dist/index.html` can also be opened directly after `npm run build`.

## Build

```bash
npm run build
```

To create a native desktop installer, install Rust/Cargo and the platform prerequisites for Tauri, then run:

```bash
npm run tauri build
```

The current environment does not have Cargo installed, so native packaging must be completed on a machine with the Rust toolchain.

## Security model

- The vault is encrypted in local browser/WebView storage with AES-256-GCM using a key derived from the passphrase via PBKDF2-SHA-256.
- Original attachments are separately encrypted before storage in IndexedDB.
- The passphrase-derived key is kept only in memory while the vault is unlocked; the session locks after 15 minutes of inactivity.
- Encrypted backups contain the encrypted vault envelope and encrypted document records. Never share a vault backup or exported review report casually.
- Lost passphrases cannot be recovered. From the locked screen, use **Forgot passphrase?** only if you accept deleting the local encrypted vault and starting fresh.

This application is preparation software, not tax or legal advice. Validate inputs, calculations, and the final return against current official guidance before submission.
