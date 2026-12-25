# Tax Credit walkthrough — implementation

Agent: Grok. Isolated checkout `C:\work\novaco-meetings`, branch `r6/meetings`, HEAD `c9ae1e834543b5ed19b0577f492ea78b48203786` plus the uncommitted meetings work already in this tree. Delivery stayed local. No deploy, no push, no live data change.

Sources: `C:\Users\Alireza\Documents\Codex\Novaco-Cursor-Meeting-Handoff\CURSOR-TAX-WALKTHROUGH-PROMPT.md` and the corrected walkthrough transcript. Client files in `docs/` were read and not edited. A02 remains corrected: `cbs_wbs` is absent from `regs2`, and `tests/server/meetings-onboarding.test.js` still asserts that. Migration `server/migrations/008-chat-case.sql` was left in place.

This pass changed only W15, W10, and W07. W21 was already fixed and was left as-is.

Deployed code was not tested. Local evidence does not establish live deployment.

## Final gate

| Command | Result |
|---|---|
| `python tools/build.py` | Built release, demo, and API HTML |
| `npm test` | `"errs":[null,0]`, 125/125 branches, `taxCredit.ok=1` |
| `node --test --test-timeout=90000 tests/server/*.test.js` | 75 pass, 0 fail |
| `git diff --check` | exit 0. Git printed CRLF warnings for rebuilt HTML and `package-lock.json` |

Windows notes:

- `python3` is not on PATH. The session used the shim `C:\Users\Alireza\AppData\Local\Temp\novaco-python3-shim`.
- Quiet-draft tax journey kept the original `<4` `scrollY` assertion (`tests/server/tax-journey.test.js:143`).

This pass: focused tax tests, `npm test`, and the full server suite each passed on the first complete run. Assertions were not weakened.

## Working tree

Branch `r6/meetings`, HEAD `c9ae1e834543b5ed19b0577f492ea78b48203786`. Nothing was committed.

Modified: `dist/novaco-portal-api.html`, `dist/novaco-portal-demo.html`, `dist/novaco-portal.html`, `package-lock.json`, `reports/need-workflow-shots/*`, `reports/needs-assessment-shots/*`, `reports/tax-credit-shots/*`, `server/cases.js`, `server/policy.js`, `server/records.js`, `src/app.js`, `src/flows.js`, `src/forms.js`, `src/shell.html`, `src/theme.css`, `tests/e2e.js`, `tests/r6-access.js`, `tests/round3-forms-flows.js`, `tests/round6.js`, `tests/server/need-workflow.test.js`, `tests/server/r6-access.test.js`, `tests/server/regulation-warning.test.js`, `tests/server/tax-credit.test.js`, `tests/server/tax-journey.test.js`, `tests/tax-credit.js`.

Untracked: `reports/novaco-meetings-implementation.md`, `reports/novaco-meetings-plan.md`, `reports/novaco-meetings-shots/`, `reports/novaco-meetings-verify.json`, `reports/tax-walkthrough-deploy.md`, `reports/tax-walkthrough-implementation.md`, `reports/tax-walkthrough-shots/`, `server/migrations/008-chat-case.sql`, `tests/server/meetings-fb-fore.test.js`, `tests/server/meetings-onboarding.test.js`, `tests/server/meetings-tax-kb.test.js`, `tests/server/tax-upload-race.test.js`, `tests/server/tax-walkthrough-forms.test.js`, `tests/server/tax-walkthrough-shots.test.js`, `tests/server/tax-walkthrough.test.js`.

This pass edited `src/forms.js`, `src/app.js`, `server/policy.js`, `server/cases.js`, `tests/server/tax-walkthrough.test.js`, `tests/server/tax-walkthrough-forms.test.js`, and `tests/server/tax-journey.test.js`. Existing uncommitted meetings and earlier walkthrough files were preserved.

## W01–W21

| ID | Status | Evidence |
|---|---|---|
| W01 | Done | Band B download and signed upload stay on onboarding. Locked prefilled `tx7` identity has no «ویرایش» and no required star. Server rejects a payload that replaces stored identity. CEO changes stay on the company profile. Screenshots: `reports/tax-walkthrough-shots/locked-identity-1280.png`, `locked-identity-390.png`. Tests: `tests/tax-credit.js`, `tests/server/tax-credit.test.js` (`identity_locked`), `tests/server/tax-walkthrough-forms.test.js`. |
| W02 | Done | Authorized queue shows the signed file with a real download. Staff can open it before approval; an unrelated company gets 403. Rejection, reason, and resubmission stay. Screenshots: `commitment-queue-1280.png`, `commitment-queue-390.png`. Test: `tests/server/tax-walkthrough.test.js`. |
| W03 | Done | «حدود تخصص» is gone from new `tx_people` entry and validation. Legacy 2-cell and 8-cell rows stay readable; months stay in the last column. Blank profile rows prefill from same-account `rd_staff` / `kb_products` / `act_portfolio` by semantic column. Explicit tax edits are kept. Test: `tests/server/tax-walkthrough-forms.test.js`. |
| W04 | Done | New-project `taxAssets()` no longer includes Band B. Onboarding still has the Band B slot. Outsourced workbook and regulation downloads stay. Tests: `tests/tax-credit.js`, `tests/server/tax-walkthrough-forms.test.js`. |
| W05 | Done for proofreading; catalogue pending | Visible `tx3` help now uses «گزینه‌ای»، «بین‌المللی»، «مناسب‌ترین». Persisted option values were kept. Official 1405 catalogue was not supplied, so no new list was imported. |
| W06 | Verified | Journey still asserts focus and `<4` `scrollY` after quiet draft save while a staff session is open. Extra reproduce: title, year, and CBS quantity at 1280 and 390, plus a staff session, in `tests/server/tax-walkthrough-shots.test.js`. Results: `reports/tax-walkthrough-shots/verify.json`. |
| W07 | Done for product projects; process document pending | «تصویر شناسنامه محصول» stays separate from the required schematic (`src/forms.js:182`, `src/app.js:813`). The card is required when `tx_ptype` is a product type and `tx_goal` is not «بهبود فرایند تولید» (`src/app.js:873`, `server/policy.js:109-113`, `216`). Process-only projects can submit without the card. Server rejects a non-image card or schematic (`server/cases.js:449-457`). Unchanged historical `tx3` without the card stays readable and resubmittable (`server/cases.js:459-463`). Tests: `tests/server/tax-walkthrough-forms.test.js` (missing card on a product project → 400 `required_form_field`; process-only submit → 200; PDF card → 415 `unsupported_file`; historical resubmit without the card → 200). |
| W08 | Verified existing | One `tx_trl_ref` download remains in the project section. Journey asserts exactly one TRL download and a 200 response when the fixture file is mounted. `tests/tax-credit.js` asserts the same single slot. |
| W09 | Kept tested month/year | `tx_start` / `tx_end` stay `monthOnly`. Journey still checks month/year selection. WBS dates stay full dates. Day precision is TODO-CLIENT. |
| W10 | Done for base amount; adjusted total pending | Quantity × unit price is stored and shown as read-only «مبلغ پایه» in column 6 (`src/app.js:713-717`, `832`, `server/policy.js:98-107`). «جمع کل (ادعایی)» stays a separate writable column 5. A submitted claimed total of `2500` stayed `2500` while the base amount became `2000`. Historical claimed total `1500` stayed `1500` after an unchanged resubmit (`tests/server/tax-walkthrough-forms.test.js:102-114`). Journey asserts the claimed cell is editable and the base cell is readonly (`tests/server/tax-journey.test.js:176-184`). Depreciation applicability and category-adjusted formulas stay TODO-CLIENT. No 10% rate was invented. |
| W11 | Kept current rules | Modules stay gated on internal execution, not IT. WBS first column stays free text. Columns still say `S_TRL` / `E_TRL`. WBS sum-of-100 stays. IT-only enforcement, WBS list, and SRL labels stay TODO-CLIENT. |
| W12 | Done | Compact titled section jumps with full `title`. Prior attachments sit in collapsible `details.tax-history`. Actual workflow stages stay. Screenshots: `project-nav-1280.png`, `project-nav-390.png`. |
| W13 | Done | `caseSubmittedViews` renders tax. Submitted `tx3` / `tx2` and authorized files are read-only. Owner, tax staff, and admin can see them; an unrelated company cannot. Drafts stay distinct. Staff review updates without a manual refresh. Screenshots: `submitted-forms-1280.png`, `submitted-forms-390.png`. Test: `tests/server/tax-walkthrough.test.js`. |
| W14 | Done for holding and liaison; unit pending | Form 2 stays. `tx_holding` is optional. Technical liaison prefills from saved same-account fields. «واحد متقاضی» stays required. Test: `tests/server/tax-walkthrough-forms.test.js`. |
| W15 | Appeals closed pending client rule | New appeals are disabled in the UI (`src/app.js:1696`) and API (`server/cases.js:340-342`, 403 `appeal_not_eligible`). A persisted «عدم تایید», a preliminary `tx5_2` negative, a missing decision, and a positive «تایید» cannot create an appeal. Previously submitted appeals stay readable. No new tax terminal. Test: `tests/server/tax-walkthrough.test.js` (`W15 new appeals stay closed for positive, missing, and preliminary negative decisions`). Screenshots: `approved-no-appeal-1280.png`, `approved-no-appeal-390.png`. |
| W16 | Done | Eight transcribed rows stay. Search covers only those rows, with a note that the full table is the download. Existing 1280/390 cost screenshots in `reports/tax-credit-shots/` still apply. |
| W17 | Documented; actor unchanged | `t8` still asks whether the company or Novaco registers the project. Company path: `t10`–`t13` (access / Form 2). Novaco path: `t14` electronic form. `t29` and `t30` remain actor `n` (نواکو). Certificate authority was not moved. |
| W18 | Done | Reproduced: a successful upload was dropped when SSE `r4Refresh` detached the original input. `r4PickFile` now reattaches to the current matching input if the screen, case, and step are unchanged. If the step changed, the file is not attached and the forbidden message is shown. Errors distinguish disconnect, wrong step, validation, size, and expired session. State transitions are not retried. Test: `tests/server/tax-upload-race.test.js`. |
| W19 | Owner action recorded | «طهماسبی و شرکا» is listed below. No account or case was deleted. Form 2 in this product is `tx2`, step `t13`. Later-stage forms are `txc` at `t24`, `txcert` at `t29`, `txApplied` at `t30`. This checkout’s `docs/` folder has markdown only. |
| W20 | Separate lane; smoke recorded | Shared login stays. Local smoke: a ready subsidiary started Needs Assessment and Investment; both opened a case form (`reports/tax-walkthrough-shots/verify.json`). No workflow change was inferred. |
| W21 | Done | Datasheet username comes from canonical `u.user`. `incompleteRepo` respects `showIf`, skips `user`/`pw`, and splits regs2 sections 1–8 from optional 9–14. Supplementary gaps show under «اطلاعات تکمیلی» with a non-blocking alert. Skipped `eco_reg=خیر` does not flag the regulation file. Screenshots: `supplementary-alert-1280.png`, `supplementary-alert-390.png`. Test: `tests/server/tax-walkthrough-forms.test.js`. This pass did not change W21. |

## Files

Edited in this pass: `src/forms.js`, `src/app.js`, `server/policy.js`, `server/cases.js`, `tests/server/tax-walkthrough.test.js`, `tests/server/tax-walkthrough-forms.test.js`, `tests/server/tax-journey.test.js`.

Earlier walkthrough files remain: `src/shell.html`, `tests/tax-credit.js`, `tests/server/tax-credit.test.js`, `tests/server/tax-upload-race.test.js`, `tests/server/tax-walkthrough-shots.test.js`, `reports/tax-walkthrough-shots/`.

Meetings edits already in the tree, including `server/records.js`, `src/flows.js`, `src/theme.css`, and `server/migrations/008-chat-case.sql`, were preserved.

`dist/novaco-portal.html`, `dist/novaco-portal-demo.html`, and `dist/novaco-portal-api.html` were rebuilt.

## Client decisions still pending

- Eligible reconsideration decision and stage
- Process-only supporting document if different from the product card
- Official technology catalogue and historical mapping
- Day precision for project dates
- Depreciation applicability and adjusted-total formulas
- IT-only module rule, WBS first-column list, and SRL labels
- Form 2 deletion, holding, and «واحد متقاضی»
- Whether any route makes the company upload the certificate
- Deletion of «طهماسبی و شرکا»
- Separate login pages
- Points for optional onboarding sections
- D01–D06 and A09

## Owner actions

- Confirm the exact «طهماسبی و شرکا» entity, deletion scope, and backup before any production change. This task did not mutate live data.
- Confirm which persisted decision and stage, if any, may open a new reconsideration request.
- Confirm the process-only equivalent of «تصویر شناسنامه محصول».
- Supply the official 1405 technology catalogue if the pending pair should be replaced.
- Confirm Form 2 source files if a packaged Word/PDF original should replace the current `tx2` data form.
- Confirm whether `t29`/`t30` should ever become a company upload. Current labels and actors stay Novaco.
