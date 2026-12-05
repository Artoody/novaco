> **Also read:** `docs/MATRIX.md` (requirement → source → agent) and `docs/FIRST-BATCH-SPEC.md` (verified spec of section F, read from all 9 PDFs; it overrides the summary in section F).

# Change list — Round 2 (from client voice notes + docs/client-files)
Sources: `docs/request.docx` (voice notes) and the PDFs in `docs/client-files/`. Quote the source in every report.

## Ownership for THIS round (replaces AGENT_TASKS.md table)
- **Agent 1:** `src/forms.js`, `src/flows.js` (step data only), `src/doc.html`
- **Agent 2:** `src/app.js`, `tests/*`
- **Agent 3:** `src/shell.html` (CSS only)
Nobody edits another agent's file. Need something there? Write it in your report.

## Contracts (so agents can work in parallel — names are FIXED)
**New/upgraded field types (Agent 2 implements in app.js; Agent 1 uses in forms.js):**
- `d` = date with a Jalali calendar popup (no typing). 
- `rl` = money in Rial, grouped by 3 digits while typing (e.g. 100,000,000,000).
- `tr` = time range «از … تا …» as HH:MM (clock-style, no free text).
- `fm` = multiple files/images/videos, any count.
Keep every existing type and every existing field key working.

**New step kind `chat` (Agent 2 implements; Agent 1 uses in flows.js):** an unlimited back-and-forth ticket loop. Novaco sends a message (text + optional attachment), the company replies (text and/or file), repeat any number of times. Step `o` options end the loop (e.g. «نتیجه نهایی: تأیید شد / رد شد» with date). Both sides see the full thread.

**Shared data repository (Agent 2 implements; Agent 1 follows the key rule):** every answered field is saved per company/user under its `key` (5th element of a field tuple). If a later form contains a field with the same `key`, it is pre-filled from the repository and shown as filled (editable only via profile). Therefore **Agent 1 must give the same `key` to the same concept in every form** (e.g. `co_name`, `eco_code`, `nat_id`, `reg_no`, `rd_name`, `liaison_name`, `phone`, `email`, `address`, `postal`) and add keys where missing.

**CSS class contract (Agent 3 styles, Agent 2 emits):** `.cal` (calendar popup), `.tr` (time range), `.money`, `.fm` (multi-file list with remove), `.chat`/`.msg.u`/`.msg.n`/`.msg.att` (ticket thread), `.pshop`/`.pcard` (product cards), `.pdp` (product page with `.slides` slideshow), `.dsheet` (company datasheet), `.staff` (staff management table), `.ro` (read-only/auto-filled field).

---
## URGENT (do first)
**U1 — Need-assessment bug (Agent 2).** Source: voice note «نیازسنجی … باگ خیلی اساسی». (a) Case disappears from Novaco inbox after opening it / leaving and returning, though the step isn't finished — must stay until the step is done. (b) Approved experts vanish («متخصص تأییدشده‌ای نیست») — experts and approvals must persist across reload, case start and role switches. Add regression tests.

## A. Registration & accounts
**A1 Subsidiaries** (`اصلاحات ثبت نام شرکتهای تابعه.pdf`) — Agent 1 forms/flow, Agent 2 engine: company name chosen in step 1 and never asked again; step-1 password renamed «رمز شرکت»; after code+password go to the same page other companies get (R&D manager, liaison, OTP phone + email…) where they choose their own username/password; company code+password is **single-use** (cannot create a second account); step 2 order: national ID, registration no., economic code, THEN legal type; legal type = list (سهامی خاص، سهامی عام، مسئولیت محدود، تضامنی، مختلط سهامی، مختلط غیرسهامی، نسبی، تعاونی تولید و مصرف، بین‌المللی); registered capital in Rial `rl`; registration date `d`; registration province = list; then HQ province, HQ city, HQ address, HQ postal code, HQ phone (this order). Read the PDF for the rest.
**A2 Knowledge-based** (`اصلاحات ثبت نام دانش بنیان_ها.pdf`) — OTP for phone AND email of both R&D manager and liaison; same changes as A1; remove the question «are you knowledge-based?»; no black/blue split — one merged form; that stage is removed from the main platform and lives only inside Calls (فراخوان); resume = file upload; then WAIT for Novaco approval; Novaco expert must see every entered field to approve/reject.
**A3 Non-knowledge-based** (voice note) — same as A2 (email OTP for both persons, no duplicate questions, lists) but NO black/blue and NO call-registration forms at all (they cannot join calls).
**A4 Faculty** (`اصلاحات ثبت نام عضو هیئت علمی.pdf`) — green fields added: English full name, national ID, position (faculty / post-doc researcher) and, if faculty, rank list (مربی، استادیار، دانشیار، استاد تمام), NDA checkbox; the extra page is removed and merged into later steps; after form + email/mobile OTP they can enter the platform; «تکمیل پروفایل» is ONE step (no black/blue); education and experience become repeatable tables with «اضافه کردن ردیف»; achievements table with counts; delete the sections the PDF marks. Read the PDF closely (it is a marked-up screenshot).
**A5 Experts** (`ساخت اکانت متخصصن برای نیازسنجی.pdf`) — remove expert self-registration from the home page. Novaco staff create the account in the admin panel and hand over username/password. Fields: name (with title lists: «جناب آقای/سرکار خانم» + «مهندس/دکتر») → «سرکار خانم دکتر ***», mobile, email, specialty, last degree (کارشناسی ارشد/دکتری/فوق دکتری), university/institute, faculty, academic rank (غیر هیئت علمی/مربی/استادیار/دانشیار/استاد تمام), username, password. Experts only log in.

## B. Shared data repository + datasheet (voice note «مخزن داده»)
**B1 (Agent 2)** repository as in Contracts; no field is ever asked twice. **B2 (Agent 2 logic, Agent 3 CSS)** Novaco staff open a company → «دیتاشیت شرکت»: a list of everything filled so far (economic code, address, managers' phones…), growing as the company works; shows which form each value came from. **B3 (Agent 1)** audit all forms for duplicated questions and align keys.

## C. Staff roles and permissions (voice note «نقش‌های پشت پرده»)  — Agent 2 (+ Agent 3 CSS)
Main admin creates staff accounts and assigns **per service** a level: **expert** (works the cases: approve, update calls, see participants), **manager** (read-only view of the unit and its staff's work), **observer**. Examples: tax-credit expert + tax-credit manager; foresight observer; investment user with edit rights; a CEO account that sees everything of all units. Plus an **Ahdaf supervisor account** (read-only): sees every subsidiary's status and requests (investment stage, first-batch stage, who applied for knowledge-based status and who didn't). Supervisor can never change anything. Novaco staff only see services they are assigned.

## D. Foresight (آینده‌پژوهی) (voice note «آینده‌پژوهی») 
**D1 (Agent 1 + Agent 2)** Type chosen first (EPC / production / investment) as step 1 of a multi-step form; then the questionnaire is **dynamic per type**: different intro text (use the FULL original wording from the 3 Word forms — do not shorten; keep sub-headings and all questions, more fields are fine). Find the Word/PDF texts in `docs/client-files/` and the earlier attachments; if a questionnaire text is missing, list it in your report instead of inventing it. **D2** The trailing section «اسناد و مدارک پرونده» looks redundant — remove it unless a source requires it, and explain in the report. **D3 (Agent 2)** uploaded documents must be downloadable by Novaco. **D4 (Agent 2)** the meeting-setting step: its description/notes text must be saved and visible to both sides; date picked from the calendar `d`; time as range `tr` (from–to). **D5 (Agent 1 flow + Agent 2)** after the meeting Novaco records a result: **approve** → continue; **reject → send the requester back to the document-upload form** to fix/complete, then the flow continues again.

## E. Knowledge-based path (مسیر دانش‌بنیان) (voice note «اصلاحات دانش‌بنیان شدن»)
**E1** A request rejected at the first meeting must NOT block the company forever — they can submit a new request later. **E2** After an approved meeting the step «قرار دادن فرم اصلی در اختیار شرکت» becomes: the company fills **Form 1** (main form, from the zip) directly on the site — NOT file upload, and NOT shown to the Novaco expert as if they fill it too; Novaco reviews → approve (→ next) or reject (→ company edits again). **E3** Then **Form 2** (supplementary), same rules (company fills; Novaco reviews). **E4** Then «ورود اطلاعات در سامانه معاونت علمی» (done by Novaco; record date). **E5** Then the **ticket loop** `chat` (unlimited rounds: Novaco asks for info/documents on behalf of the Scientific Vice-Presidency, company answers by text and/or file, Novaco confirms «received, uploaded», repeat) until the final result: «تأیید شد/رد شد» + date, shown to the company. The loop may be zero rounds. Fix the double-display bug: forms must show only to the actor who fills them.

## F. First-batch production (تولید بار اول) — 4 modes (voice note + zips `فرمهای تولید بار اول`, `مراحل تولید بار اول`)
Do NOT label them «mode 1/2/3» in the UI. Start by who submits: **client company** registers a need ⇄ **contractor/producer** registers a product. Modes (internal names): (1) client needs a never-produced product → Novaco finds a knowledge-based producer → checks, Scientific Vice-Presidency review, then the two companies are connected; includes ticket loops; (2) producer has/can make a never-produced product → Novaco finds a client; (3) client and contractor are already known → Novaco only mediates the cooperation model and the Vice-Presidency communication; (4) request rejected by Novaco or by the Vice-Presidency («not first-batch») → the two sides are still connected directly, without first-batch rules/steps. The old flow was built from outdated files — **rebuild `fb`/`fbr` flows and forms from the NEW PDFs** in `docs/client-files/مراحل…` and `…/فرمهای…` (tables 3 and 4 are in separate PDFs). Agent 1 flows+forms, Agent 2 engine (`chat`), Agent 3 CSS.

## G. Company technology plans → shop (`اصلاحات طرح های شرکتهای فناور.pdf`)
**G1 (knowledge-based company side)** shop-like look; add form: type (product/service), title, field, description, photos & videos (any number), catalog (upload), extra description (time, cost, details); remove the section the PDF marks as redundant; the company can later **view, edit and delete** its products/services. **G2 (subsidiary side)** clicking an item opens its own product page like a shop: type, field, provider company, title, images/videos as a slideshow, description, then the request button. Agent 1 form, Agent 2 views, Agent 3 CSS.

## H. Always
Update `src/doc.html` flow narrative, keep the test shortcuts, extend `tests/e2e.js` to cover every change, `npm test` must pass.

---
# ADDENDUM — details read from the IMAGES inside the PDFs (they override/extend the text above)
Agents: the PDFs are marked-up screenshots. **Render every page to an image and LOOK at it** (e.g. `pdftoppm -r 110 -png file.pdf out`); text extraction alone misses the arrows and red notes.

## A1 Subsidiaries — rest of the list (items ک → ن of the PDF)
- Before the board-members table, add a **CEO table** (one row): full name, nationality, national code or passport no., birth date `d`, degree, mobile, email.
- In the CEO row, board-members table and R&D staff table, **degree = list**: دیپلم، فوق‌دیپلم، کارشناسی، کارشناسی ارشد، دکتری، فوق‌دکتری، حوزوی.
- R&D staff: ask the field of study AND the last degree.
- «تکمیل پرونده (فیلدهای مشکی)» is **removed entirely for subsidiaries**. A future «project supplementary info» section replaces it — details come later; for now just remove.

## A2 Knowledge-based — from the screenshots
- OTP page: two codes (R&D manager mobile, liaison mobile) PLUS two email codes, then captcha.
- Dashboard: the button «تکمیل پروفایل (مرحله ۱ – فیلدهای مشکی)» and the black/blue wording disappear from the main platform; it moves inside the **Calls** section as one merged form.
- Resume row in the table = file upload.
- Final: waiting-for-Novaco-approval screen; Novaco expert sees ALL entered fields.

## A4 Faculty — from the screenshots (8 pages)
1. Registration page gets: English full name, national code, position checkbox (هیئت علمی / محقق پسادکتری; rank list مربی، استادیار، دانشیار، استاد تمام only when «هیئت علمی»), NDA tick «فرم عدم افشای اطلاعات (محرمانگی) را خواندم و می‌پذیرم».
2. The separate page «مدرک اثبات هیئت علمی» is **deleted**; its upload moves into profile completion (see 5). After this form + email OTP + mobile OTP the user enters the platform.
3. Dashboard button becomes just «تکمیل پروفایل», one step (no black/blue, no «مرحله»).
4. In the profile form, the whole top block (NDA, identity and university info) is **deleted** — already collected. Remove the text in parentheses from the labels «کد پستی (برای عقد قرارداد لازم است)» and «آدرس (از روی کد پستی خوانده می‌شود)».
5. Profile = three repeatable tables (button «اضافه کردن ردیف») + counts table + one upload:
   - **Education (required):** مقطع، رشته، دانشگاه، سال شروع، سال پایان، معدل (+ the PDF text also lists کشور، شهر, check the page).
   - **Work/executive history:** موسسه، سمت، کشور، شهر، سال شروع، سال پایان، فعالیت‌های برجسته.
   - **Research (counts, one number per row):** تعداد طرح‌های پژوهشی اجرا شده، در دست اجرا، ثبت اختراع داخل کشور، ثبت اختراع خارج از کشور، جوایز دریافتی داخل کشور، جوایز دریافتی خارج از کشور، طرح‌های دانش‌بنیان، طرح‌های نیمه‌صنعتی.
   - **Upload (required):** «حکم کارگزینی» — the former «مدرک اثبات هیئت علمی». Applicant may upload ONE of: کارت هیئت علمی, حکم کارگزینی, official university letter with stamp/signature.
6. Then the user waits for Novaco approval. The Novaco expert must see **all** completed fields (today only name, university and file) and the uploaded file must be **openable/downloadable**.

## G Technology plans → shop — from the screenshots
**G1 company side:** shop-like look with two rows, «محصولات» and «خدمات», each a card strip (image, title, «ارائه‌دهنده: شرکت …», «جزئیات» button, arrows to scroll). The add form has: type (محصول/خدمت), title, field, description, photos & videos (any number), catalog (upload), extra description (time, cost, details). The red-circled section «اسناد و مدارک پیوست» is wrong → delete. The company can later view/edit/delete its items.
**G2 subsidiary side:** click a card → product page: type, field, provider, title, images/videos as a **slideshow**, description, extra description, buttons «دانلود کاتالوگ» and green «ثبت درخواست». Click request → request page: «شما در حال ثبت سفارش برای … (محصول/خدمت) … از شرکت … هستید», small image, buttons «دانلود کاتالوگ» and «بازگشت به صفحه محصول», text box «توضیحات تکمیلی خود را وارد نمایید», button «ثبت نهایی درخواست», and the note «پس از ثبت نهایی، درخواست شما توسط کارشناسان نواکو بررسی شده و به زودی با شما تماس گرفته می‌شود». Also a **«سفارش‌های من»** list (date, product, status, details) like a shop's order history.

## Not yet read by the author of this file
The 9 PDFs in `docs/client-files/مراحل تولید بار اول/` and `…/فرمهای تولید بار اول/` (flow diagrams and form tables for section F) — **Agent 1 must read them as images** and write a per-mode step list in the plan BEFORE changing `fb`/`fbr`. Also section D (foresight): the three Word questionnaires were attached in the earlier chat, not in `docs/` — ask the user for them if they are not in the repo; do not shorten or invent text.
