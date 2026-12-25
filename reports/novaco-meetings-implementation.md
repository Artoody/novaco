# Novaco meetings — implementation

Agent: Grok. Isolated checkout `C:\work\novaco-meetings`, branch `r6/meetings`, started from `c9ae1e8`. Delivery stayed local. No deploy, no push to `main`, no VPS change.

Protected trees at the end of this work:

- `C:\work\novaco-latest` remained `7d9adc8` with 78 status entries.
- Release checkout `novaco-v6-finish` remained `c9ae1e8`. This task did not edit that tree.

Baseline record: `reports/novaco-meetings-plan.md`.

## Final gate

| Command | Result |
|---|---|
| `python tools/build.py` | Built release, demo, and API HTML plus hashed `/media/bundle` assets |
| `npm test` | `"errs":[null,0]`, 125/125 branches, `taxCredit.ok=1` |
| `node --test --test-timeout=90000 tests/server/*.test.js` | 69 pass, 0 fail |

Windows notes:

- `python3` is not on PATH. The final `npm test` used the session shim `C:\Users\Alireza\AppData\Local\Temp\novaco-python3-shim`.
- One earlier server-suite run failed `browser.test.js` because `listen({port:0})` received Chromium-blocked port 6000 (`ERR_UNSAFE_PORT`). The immediate rerun passed 69/69. Assertions were not weakened.
- `git diff --check` reported only existing CRLF warnings.

Quiet-draft tax journey (`tests/server/tax-journey.test.js`) kept the original `<4` `scrollY` assertion. At 390px the progress label grew from `۰٪` to `۴۸٪` and wrapped the sticky `.fp` bar by 30px. Phone CSS now stacks the bar and keeps the label on one nowrap line, so draft progress no longer moves the page. Section nav sticky offset at 600px is `220px`.

## Live checks

Fixture accounts, fresh SQLite files, loopback only. Evidence: `reports/novaco-meetings-verify.json` and `reports/novaco-meetings-shots/`.

- Unauthenticated `PATCH /api/records` → 401.
- Other company meeting write → 403. Company meeting write → 403.
- Unverified online URL → 400 `invalid_meeting_url`. Staff save of `https://meet.example.test/room` → 200. Company reload kept mode and link.
- Second active `kbp` → 409 `duplicate_kbp`.
- Tax expert could read the tax case and could not write a `kbp` case (403). Stored broker stayed empty.
- Started incomplete `act_portfolio` row → 400 `required_form_field`. First-eight save → 200. Need case start after that → 200.
- Existing DB created through migration `007` kept the old chat after `008-chat-case.sql` added nullable `chats.case_id`.
- Two browser sessions: staff saved an in-person meeting, company saw it without a manual refresh, then still saw it after reload.
- D05 hashes of the seven tax assets in `novaco-v6-finish/assets` still match the baseline table. No asset bytes were replaced.

RTL screenshots at 1280 and 390: onboarding, supplementary onboarding, dashboard, tax list, tax form, knowledge-based meeting, staff meeting form, admin subsidiary search.

## Coverage

Status vocabulary: Done / Verified existing / TODO-CLIENT.

| ID | Final | Evidence |
|---|---|---|
| A01 | Verified existing | `otp-delivery`, `browser` invitation, `api` login/CSRF |
| A02 | Done | First eight `regs2` sections required, including both financial files. Initial section 7 no longer shows «CBS و WBS پروژه‌ها» (`cbs_wbs`). Stored legacy `cbs_wbs` values stay readable and downloadable. `act_model` includes «سایر». Sections 9–14 optional via `s2x` / «اطلاعات تکمیلی». `meetings-onboarding`, `round6` hand fill, e2e s2 |
| A03 | Done | `requiredCells` on board, CEO, R&D, portfolio. UI and `cleanS2`/`verifyForm` reject a started incomplete row and ignore a blank starter row. City held until a province exists; clearing province restores the all-cities fallback and keeps the select disabled. e2e `city fallback` |
| A04 | Verified existing | `kb_products` already has multiline «شرح محصول و کاربرد» and «مشخصات فنی». `act_portfolio` unchanged. `shareholders` columns: نوع سهامدار، نام سهامدار، کد/شناسه ملی/فراگیر، درصد سهام. Faculty `name_en` kept. Tax `tx_people` «ملیت» kept |
| A05 | Done | `eco_reg=بله` requires `eco_reg_file` PDF/image. Server checks MIME and owner. Reviewer download allowed; another company denied. «خیر» hides the file and keeps the existing warning. Industry 4 stays a separate toggle. `ind_place` is distinct from `website` |
| A06 | Verified existing | `form-validation`, browser form UI, `r6` required-one-by-one |
| A07 | Done | Admin subsidiary list has `#subq` name/code search. Blocked-service and missing-case paths retested in `r6-access` and call-gate tests |
| A08 | Verified existing | Invitation flags write reminders. `invGate` stays permissive. `r6-access` |
| A09 | TODO-CLIENT | «منابع دانشی» heading cleanup remains a review list. Stable keys kept. No bulk import |
| T01 | Verified existing | `tax-credit`, `tax-journey` both onboarding branches |
| T02 | Verified existing | Native `tx3` and workbook path |
| T03 | Done | List maps شناسه، سال درخواست اعتبار مالیاتی، وضعیت درخواست، حوزه های فناوری، کارگزار ارزیابی. Project link, allocations, progress, search, and filters kept. Missing broker shows ثبت نشده and is not filled from the internal assignee. Tax workflow has no `xrej` terminal, so «رد شده» cannot be persisted as a case end state. Filter «رد شده» remains in the UI for that unused label |
| T04 | Verified existing | `tx3` catalogue checks. Official 1405 catalogue still pending under D05 |
| T05 | Verified existing | TRL download, schematic, innovation, month pickers, cost-row rule. `taxAssetRefresh` keeps the Persian download label |
| T06 | Verified existing | Depreciation rows and image download when the asset is mounted |
| T07 | Verified existing | Form 2 tax-return toggle, product photos, affidavit PDF |
| K01 | Verified existing | Submitted Form 1 sheet. e2e closes the leftover review case so later starts are not blocked by K06 |
| K02 | Done | Meeting mode, date, time, online link or in-person location. Unverified URL rejected. Old `pl`/`note` records remain readable. Reviewer and company see the saved meeting after reload |
| K03 | Verified existing | Chat at `k9`, dates at `k8`/`k11` |
| K04 | TODO-CLIENT / verified existing | FB certificate remains PDF/image. Slide 5 mandatory trio unproven |
| K05 | Verified existing | «ندارد» hides affidavit fields |
| K06 | Done | One active `kbp` per company. Concurrent creates leave one active case. Historical duplicates stay visible. Returned-for-correction stays active. Rejection releases the slot and notifies the company. Completed `xok` does not block a later application |
| F01 | Verified existing | `prod_name`, `prod_brand`, `prod_domain`, `deliver_by` |
| F02 | Verified existing | Timeline hides unused branch steps |
| F03 | Done | Employer `fb1` technical keys are explicit `fb1_18`–`fb1_20` and `fb1_22`–`fb1_26`. Legacy `fb1_21` stays readable. «سازندگان اصلی خارجی و مدل محصول مرجع» is required on contractor `fb2`/`m2a`, joint `fb3`/`m3a`, and employer-start contractor step `fbeval1`/`m1k`. `m2m`/`m3g` stay on `fbeval` |
| F04 | Verified existing | Staff `fbt1`/`fbt3` |
| F05 | Verified existing | `rmfile` / `fmrm` |
| P01 | Done | Pre-submit «تغییر نوع پرسشنامه» stays on the same case and keeps the draft. Stale write 409. After submit, type change is `questionnaire_locked`. One foresight case remains |
| P02 | Verified existing / TODO-CLIENT | 16 EPC documents stay optional. Pazan priorities wait |
| P03 | Verified existing | Complementary meeting `o2`. Two-session meeting refresh covered by K02 |
| P04 | Done | After delivery, «درخواست اصلاح» opens support with `topic:'fore'` and the case id. Another company's case is rejected. Company, admin, and support are notified. Delivered file and history stay. Owner cannot reopen to `o1docs` |
| P05 | Verified existing | `need-workflow`, `needs-assessment-login` |
| X01 | Verified existing | Quiet draft save: tax-journey focus and `scrollY`, no staff toast on the draft event |
| X02 | Verified existing | Projection tests |
| X03 | Verified existing | `staff`, `roles-walk` |
| X04 | TODO-CLIENT | Audited undo remains. No destructive step deletion |
| X05 | Verified existing | Mark-all-read, tickets, recovery, duplicate code, calendar |
| D01 | TODO-CLIENT | Investment stays permissive with reminder flags |
| D02 | TODO-CLIENT | Supplemental retirement, points, landing copy, bulk import wait for client text |
| D03 | TODO-CLIENT | Slide 5 mandatory trio and certificate wording unproven |
| D04 | TODO-CLIENT | Pazan document priorities and formal foresight reopen stay open. P04 is a ticket |
| D05 | TODO-CLIENT | Official catalogues and publishable templates pending. Existing assets rehashed, not replaced |
| D06 | TODO-CLIENT | No tighter main-admin limit |

## Files

Product: `src/forms.js`, `src/flows.js`, `src/app.js`, `src/shell.html`, `src/theme.css`, `server/policy.js`, `server/cases.js`, `server/records.js`, `server/migrations/008-chat-case.sql`.

Tests: `tests/server/meetings-onboarding.test.js`, `tests/server/meetings-tax-kb.test.js`, `tests/server/meetings-fb-fore.test.js`, plus updates in `tests/e2e.js`, `tests/r6-access.js`, `tests/round6.js`, `tests/round3-forms-flows.js`, `tests/tax-credit.js`, `tests/server/r6-access.test.js`, `tests/server/regulation-warning.test.js`, `tests/server/need-workflow.test.js`.

`package-lock.json` changed during local `npm install` and is not part of the meeting behaviour.

## A02 correction (21 Dec 2026)

The meeting spec removes the third upload from section 7 of the initial subsidiary form. The earlier meetings implementation left «CBS و WBS پروژه‌ها» (`cbs_wbs`) as an optional input. That field is now absent from `regs2` section «مدارک مالی و پروژه‌ها».

Kept:

- Both prior-year financial files remain required (`fin_y1`, `fin_y2`).
- The first-eight-sections completion gate is unchanged.
- Existing `cbs_wbs` values stay on the account. A later onboarding save that omits the key restores the stored upload in `server/records.js`.
- `cleanS2` still checks file ownership when `cbs_wbs` is present.
- Company and admin projections still include the stored key. `keyLabel('cbs_wbs')` still returns «CBS و WBS پروژه‌ها», so the company datasheet can show and download the legacy file.
- Unrelated WBS/CBS fields remain: `proposal_wbs`, `proposal_cbs`, and form `wbs`.

Regression: `tests/server/meetings-onboarding.test.js`

- Field `cbs_wbs` is absent from `regs2`.
- `fin_y1` and `fin_y2` stay required; omitting either returns `missing_file`.
- A new subsidiary completes the first eight sections without `cbs_wbs`.
- A legacy subsidiary that already stored `cbs_wbs` keeps that file id after a later save that omits the key. The company and admin can still download the file.

Browser: demo registration for subsidiary `1002`, then initial onboarding at 1280 and 390. Section 7 showed only the two required financial uploads. Sample fill completed onboarding without `cbs_wbs`. After injecting a stored `cbs_wbs`, the admin datasheet showed «CBS و WBS پروژه‌ها» and «دانلود legacy-cbs.pdf». Screenshots: `reports/novaco-meetings-shots/a02-s2-1280.png`, `a02-s2-390.png`, `a02-legacy-dsheet-1280.png`.

A02 files: `src/forms.js`, `src/app.js`, `server/records.js`, `tests/server/meetings-onboarding.test.js`, rebuilt `dist/novaco-portal.html`, `dist/novaco-portal-demo.html`, `dist/novaco-portal-api.html`.

## Recheck after A02

| Command | Result |
|---|---|
| `python tools/build.py` | Built release, demo, and API HTML |
| `npm test` | `"errs":[null,0]`, 125/125 branches, `taxCredit.ok=1` |
| `node --test --test-timeout=90000 tests/server/*.test.js` | 69 pass, 0 fail |
| `git diff --check` | Clean aside from existing CRLF warnings |

The tax journey `scrollY` assertion was left unchanged. Server coverage stayed at 69 because the A02 checks were added to the existing onboarding tests.

## Handoff files

Needed for the next agent: the uncommitted meetings tree on `r6/meetings` at `c9ae1e8`, including `server/migrations/008-chat-case.sql`, this report, `reports/novaco-meetings-plan.md`, and the A02 source/test edits above.

Keep separate: `package-lock.json`, generated QA screenshots under `reports/need-workflow-shots/`, `reports/needs-assessment-shots/`, `reports/tax-credit-shots/`, and `reports/novaco-meetings-shots/`.

## Open items

D01–D06, A09 heading cleanup, K04 slide 5 trio, P02 Pazan priorities, and the tax «رد شده» terminal remain TODO-CLIENT. No commit was made. No push or deploy.
