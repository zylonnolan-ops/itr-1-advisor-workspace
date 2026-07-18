# ITR-1 Advisor Workspace Demo Script

## 1. ITR-1 Advisor Workspace

This is ITR-1 Advisor Workspace, a local-first preparation tool for Indian income tax return form ITR-1 for assessment year twenty twenty six, twenty seven. It is designed for one preparer managing multiple client returns, with privacy, review, and official filing boundaries built in from the start.

## 2. Private Vault First

The first screen is the vault. Client records and documents are encrypted on the device using a passphrase. The app does not store Income Tax portal credentials and it does not sync taxpayer data to a cloud account. If the passphrase is lost, the app is honest about it: the vault cannot be recovered, only reset.

## 3. Advisor Dashboard

After unlocking, the preparer gets a dashboard for multiple clients. Each return has its own state, such as draft, review required, ready to export, submitted, or verified. The overview highlights blockers and shows what to fix next.

## 4. Eligibility Screening

The eligibility screen checks whether the client appears suitable for ITR-1. It covers conditions such as residential status, total income, house properties, foreign assets, business income, and limited section one twelve A gains. If the case does not fit ITR-1, export is blocked and the preparer is told why.

## 5. Income And Regime Comparison

The income screen captures the practical parts of the return: salary or pension, interest, house property, deductions, TDS, advance tax, self-assessment tax, challans, interest, and fees. The app compares old and new tax regimes side by side, and requires the preparer to choose one before export.

## 6. Document Review

Source documents can be attached to the encrypted vault. For machine-readable PDFs, the app suggests values and records the page and confidence. Nothing is silently trusted. Every imported number must be reviewed and explicitly confirmed before the return can move forward.

## 7. Validation And Exports

The review screen separates blockers from warnings. Once blockers are cleared, the app can export a readable review PDF and a preparation JSON. The JSON is intentionally a handoff file, not a direct portal upload, because the official schema requires registered software identifiers and a digest.

## 8. Official Filing Follow-up

Final filing still happens outside this app, through the official Income Tax portal, current offline utility, or an approved ERI workflow. The app then tracks the acknowledgement number, submitted date, and verification outcome so the preparer does not lose the last step.

## 9. Built With Codex

Codex was used throughout the build: shaping requirements, checking official constraints, writing the React and TypeScript implementation, testing tax and eligibility rules, generating documentation, fixing issues, and publishing the hosted demo. The product itself stays local-first and does not send taxpayer data to AI services.

## 10. Ready To Share

The result is a practical, privacy-first workspace for the preparation stage of ITR-1 filing. The hosted demo is shareable, and every visitor starts with their own empty browser-local vault. Next steps include native installers, bundled OCR, and separately reviewed rule packs for future assessment years.
