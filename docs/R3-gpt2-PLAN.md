# Round 3 platform implementation plan

- Publish notify(uid, title, txt, caseId) and zipFiles([{name,data}]) in src/app.js and document the contracts in AGENTS.md.
- Add inbox and SMS entries at workflow boundaries. Preserve stored keys, migrate missing collections on load, and keep tab synchronization from overwriting unrelated changes or losing drafts. Add history navigation and real actor labels.
- Compute subsidiary rank from 10 points per submitted case, 1 per distinct logged step per case, and 5 for a successful finish. Sort score descending, with name and ID as tie-breakers. Add registration terms with one-time consent, isolated support accounts and threads, account actions, and request history. Register the Support role in src/flows.js only.
- Group the existing Novaco queue by permitted service. Surface submitted call cases across workflow states and export each call's submitted applications and attachments in one ZIP. Keep individual case downloads.
- Exercise A1–A12 in Playwright and check widths 390 and 1280. Run the existing npm test entry point and report all outcomes in reports/r3-gpt2.md.

Risks include legacy records with missing fields, multi-tab writes, form and attachment state during refresh, protected case data in exports, and changes to existing test assumptions. Use the Round 3 client answers and annotated source extracts. Mark placeholder legal wording, contact details, and download coexistence as TODO-CLIENT. Keep production SMS and server push outside the browser demo.
