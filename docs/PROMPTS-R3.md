# Round 3 — implementation prompts (GPT agent A, GPT agent B, Grok/Antigravity C)

Project: C:\work\novaco-cursor (single-file Persian RTL portal; `src/*` -> `tools/build.py` -> `dist/novaco-portal.html`; `npm test` must stay green: "errs":[null,0]).
Read first: AGENTS.md, docs/MATRIX.md, docs/client-files/new-changes-2/CHANGES-R3.md and docs/client-files/new-changes-2/gpt-extract/00-index.md (+ the per-PDF md files). Source of truth for the client's wishes = gpt-extract/*.md (page-by-page, P001..P055).

COMMON RULES (all agents)
1. Plan first: write docs/R3-<agent>-PLAN.md (what you will change, files, risks), then implement.
2. Do not guess a client requirement. If unclear, take the default stated here, mark it `TODO-CLIENT` in the code comment and in the report.
3. Keep: vanilla JS, single output html, localStorage, RTL, Persian digits in display, existing keys (never rename a stored key; add new ones). Do not break the 115 e2e branches; extend tests/ for every new behaviour (one e2e per P/G item or group).
4. Test-only shortcuts (OTP 1234, admin/admin, sample subs 1001-1004, «پر کردن نمونه») stay for now.
5. Write the full report to reports/r3-<agent>.md (per item: ID, status DONE/PARTIAL/BLOCKED, files+lines, how you tested, TODO-CLIENT). Do NOT report in chat: reply only with the report path + one line.
6. No branches/worktrees: work in place; run `npm test` at the end and paste the last lines into the report.

=====================================================================
AGENT B — FORMS & FLOWS FROM THE PDFs (GPT agent, strong model recommended for tax-credit routing)
Files you own: src/forms.js, src/flows.js, tests/. Touch src/app.js only for the small engine hooks listed below.

B1 Calls (companies + faculty), P002-P011, P014-P017, P018-P021:
 - Rename «کارفرما» -> «کارفرما/صنعت» (faculty form + table headers); «تاریخ اجرا» stays a Jalali calendar picker (type ::d / "d"); split «ناظر صنعتی و تماس» into «ناظر صنعتی پروژه» + «شماره تماس ناظر صنعتی».
 - Remove «توضیحات» from the call apply steps; add a downloadable «فرم پروپوزال» (generate from docs/client-files/new-changes-2/proposal-form.md as a .doc/.html file built in JS: fixed template, download button) next to the proposal upload.
 - Rejection text exactly: «متاسفانه پروپوزال ارائه شده توسط شما پذیرفته نشده است.» and it is sent to the applicant (inbox/notice list + timeline entry). Conditional-accept status exactly: «پروپوزال ارائه شده توسط شرکت شما، مشروط به انجام یک سری اصلاحات پذیرفته شده است.» Reserve status exactly: «پروپوزال ارائه شده توسط شرکت شما، به صورت رزرو پذیرفته شده است. لطفاً تا اعلام نتیجه نهایی منتظر بمانید.» (use the same sentences for faculty; TODO-CLIENT: «شرکت شما» wording for faculty).
 - Corrections: the expert enters a required-corrections LIST (repeatable rows) before the applicant's revised-proposal upload; delete «شرح اصلاحات انجام‌شده»; the corrections upload step belongs to the APPLICANT side only (expert sees read-only status); remove the redundant post-approval note step (auto-advance). Reserve company promoted -> goes through corrections if needed, then interview invite.
 - «خلاصه شرح خدمات» becomes optional. Scanned final contract downloadable by both parties. Expert step "download the two previous submissions" = two download links only (no note/result input; a single «انجام شد» button advances). Contract completion moves to the selected company's side after the draft is delivered; Novaco gets a read-only view.
 - Faculty interview: expert's note/comment is visible to the applicant in the interview view. Meeting steps everywhere (calls, tax, needs): date = Jalali calendar picker, time = two fields «از» and «تا» (type=time style, stored as "HH:MM-HH:MM"; keep reading old single-value records).
 - Companies call project info (P001): Excel is NOT supplied by the client. Default: keep the in-portal form `tcq`, ADD «دانلود فایل اکسل (CSV)» that exports the form's fields/tables as UTF-8-BOM CSV and an optional «بارگذاری فایل تکمیل‌شده» upload kept as attachment. TODO-CLIENT: real workbook.

B2 Tax credit, P025-P048, P037-P041:
 - Remove «(مسیر را سامانه تعیین می‌کند)» from the Form 1 title AND the timeline step title.
 - Form 7: show the commitment text (generated: company name, national id, CEO name) in a printable block with a «چاپ / دانلود متن تعهدنامه» button; CEO name + national id are auto-filled from the shared data repository (SHARED / registration profile) and shown read-only with an «ویرایش» toggle; only ask when missing.
 - Money fields use the grouped-thousands input (existing `rl`/`n` handling) with Persian digits and «/» separators, e.g. ۲۵/۰۰۰/۰۰۰/۰۰۰: project total cost, expense amounts, allocation amount, applied-credit amount. All dates = Jalali calendar picker.
 - Form 4: split contacts into 3 fields each (name, phone, email) for technical contact and for employer; add «بارگذاری اطلاعات از اکسل» (CSV/xlsx upload that fills the table; TODO-CLIENT template).
 - WBS/CBS step: client asks "which workflow row is this?" -> keep it but mark TODO-CLIENT and add a one-line help text; do not remove.
 - «پاسخ مکتوب» becomes «فرم شماره ۹»: structured table (item/question raised, response, attachment per row, add/remove rows) + general note. TODO-CLIENT: real content of Form 9.
 - Expenses table: add/remove rows, grouped amount, calendar date, and a per-row file column (invoice/evidence) replacing the single «اسناد و مدارک» upload (each row's file required).
 - After the certificate is issued the applicant sees a «دانلود گواهی اعتبار مالیاتی» link on the case. Novaco can download the uploaded commitment letter at the review step.
 - Routing: when Form 1 answer = R&D project «دارد»/«بله», the flow MUST go Form 7 -> commitment review/account creation -> Form 8 -> define proposed projects (these were skipped in the client's test). Form 2 must be reached on every path that leads to registration in Etebar 14 (client saw it skipped). Audit every branch with a script and add an e2e per branch.
 - New step P039 «ثبت امن اطلاعات ورود سامانه اعتبار ۱۴» (applicant side) between "company agrees to give access" and Novaco's "registers and follows up": username+password fields stored ENCRYPTED (WebCrypto AES-GCM, key derived from a Novaco-held secret; never store plaintext, never render in lists or logs; Novaco expert gets a «نمایش اطلاعات» button that decrypts, writes an audit log line). Add a comment that production needs server-side KMS.
 - Final allocation step labels: «مبلغ نهایی اعتبار تخصیص یافته (ریال)», «تاریخ تخصیص». «اعمال اعتبار مالیاتی» form fields become exactly: «مبلغ اعتبار مالیاتی اعمال شده (ریال)», «تاریخ اعمال مبلغ اعتبار مالیاتی», «توضیح (اختیاری)».

B3 Needs assessment, P049-P055:
 - Remove the applicant confirmation step «آیا واقعاً این نیازها را دارید؟» and the final RFP approval step «تأیید نهایی RFPها» (the needs are decided in the meeting; after final RFPs are sent to industry the case ends/advances without approval). Update `next/nx` sentences, MATRIX and process map (src/doc.html).
 - Specialist steps: delete «خلاصه پیشنهاد برای رفع نیاز» and «نیازها» textareas; only the file is required.
 - After "team formed": add Novaco step «هماهنگی زمان بازدید مجدد از شرکت (صنعت) به همراه متخصصین» and «انجام بازدید» (default: BEFORE the optional specialists meeting). On the optional specialists meeting add button «جلسه لازم نیست» that skips the step. TODO-CLIENT: relation between the 2nd visit and the optional meeting.

B4 Investment gate S5/S6/S7: remove the prerequisites in `invGate` (return ok:true always but keep the function for later) and the UI text that mentions them; investment stays available to all roles that currently have it in ACCESS.

B5 Proposal form (P002/S8): implement the structure of proposal-form.md as a real on-platform form `proposal` (title; summary <=500 words with word counter; estimated cost + duration; WBS grid 6 rows x 24 months checkboxes with editable row titles; collaborators table; outputs table with two independent checkboxes; similar past projects; tax-credit history; innovation text; CBS table 6 rows). Use it as the proposal step in both calls (alternative to uploading) and as the downloadable Word-like template. TODO-CLIENT: currency/year/duration units.

Acceptance: every P-ID in 00-index.md has a line in your report; e2e test per flow; `npm test` green.

=====================================================================
AGENT A — PLATFORM FEATURES (GPT agent, STRONGEST model — touches the engine)
Files you own: src/app.js (engine), src/shell.html only for the new UI pieces (the visual redesign is Agent C's job — keep your markup semantic and class-based so it can be restyled). Do not edit forms.js/flows.js except to register new roles/services.

A1 Inbox (G5): per-user notification list (bell + badge in the header, page «صندوق پیام»): every event that creates a task/step for the user, status changes, rejection/acceptance messages, SMS-log entries. Mark read/unread. Store in DB.inbox[uid].
A2 Real-time (G6): same-browser tabs sync via the `storage` event + BroadcastChannel; polling timer (3 s) re-renders the current screen without losing form input; add a visible «به‌روزرسانی شد» toast. (Server push = production note.)
A3 Back/forward (G11): browser back/forward works (hash routing/history.pushState per screen); «بازگشت» button at top AND bottom of every inner page (not on the home page).
A4 Dynamic actor labels (G7): the timeline "who" chip shows the real actor (company name / «نواکو — <expert name>» / faculty name / specialist name) instead of generic «شما/نواکو».
A5 Live leaderboard (G9): page «رتبه‌بندی شرکت‌های تابعه» for the holding: score per subsidiary computed from its cases/steps (define formula in docs, keep simple and shown on the page), refreshed live; visible to subsidiaries, CEO, supervisor, admin.
A6 Terms (G10): registration checkbox «قوانین و مقررات را می‌پذیرم» with a modal text (placeholder text, TODO-CLIENT) required before submit; stored with timestamp.
A7 Support (G12/G14): new role «پشتیبان» (Support) + a contact block (phone/email/WhatsApp placeholders in one config object) + a simple chat: user<->support threads stored in DB.chats; support account sees all threads, can reply; unread badges feed the inbox.
A8 Account menu (G3): header menu: profile, edit info, change password, request history, inbox, logout. Admin (Novaco) can open any user and see credentials (demo only, comment it) and reset password.
A9 Request history (G13): page «سوابق درخواست‌ها» for every user: all their cases of every service with status, date, last step, link to the case (extend beyond shop orders).
A10 SMS (G16): SMS log (DB.sms) written on: registration, OTP, each new task for a user, final decisions, and a weekly "score" message to subsidiaries; page for admin «گزارش پیامک‌ها». Demo = log only, with a single `sendSms()` adapter to be replaced by a real gateway.
A11 Bulk ZIP per call (P022/P012/P013): Novaco work queue grouped into per-service tabs (calls, needs, tax, first-batch, investment, plans…) with counts; every call row has «دانلود همه (ZIP)» that bundles the applicants' info (one text/CSV per applicant) and their uploaded proposals/files into ONE zip. No libs: write a small store-only ZIP writer (CRC32, UTF-8 names) in JS. Keep the single-case download too (TODO-CLIENT: coexistence). Make sure ALL submitted company-call cases reach the queue (client reports missing ones: audit the `visible-in-queue` filter and add a test with 3 submitted company calls).
A12 Shared helpers B needs from you (publish them in the first hour, then continue): `dlText(name, mime, text)`, `zipFiles([{name,data}])`, `notify(uid,title,txt,caseId)`, `fmtMoney(n)`/`parseMoney(s)` (Persian digits, «/» grouping), `jpicker(el)` Jalali calendar popup (vanilla, no libs; reuse the existing `d` field if one exists), `timeRange` field type. Document them in AGENTS.md.

Acceptance: report with every A-ID; e2e for each; mobile 390px + desktop 1280px no horizontal scroll; `npm test` green.

=====================================================================
AGENT C — VISUAL REDESIGN G2/G17 (Grok or Antigravity; run LAST, after A and B are merged)
Only touch src/shell.html (CSS) and presentational markup/class names in src/app.js render helpers — NO logic changes, no key renames. Goal: modern, calm, professional holding-company look (CEO demo): consistent design tokens (colors, radius, shadows, spacing scale), Vazirmatn/IRANSans-like font stack with local fallback (no external requests), clearer cards for tasks/timeline, readable tables on mobile (cards or horizontal scroll inside the table only), accessible contrast, focus rings, dark header, stepper/progress, empty states. Keep file size reasonable. Verify at 390 / 768 / 1280 px with screenshots saved in reports/r3-C-shots/. After finishing run `npm test` and report to reports/r3-C.md.
