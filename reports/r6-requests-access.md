# R6 WP-A — Requests, access and gating

Branch `r6/requests-access` from `origin/main` `4aec305` (V5). Defaults D1–D8 from the Round 6 master prompt; D2 is applied here.

## Live check

`GET /version` on `https://novaco-r4-production.up.railway.app` and `https://novaco-r4-design-production.up.railway.app` both returned HTTP 404 (Application not found). Live is not ahead of `main`, so this package stays on `4aec305`.

## Client sources

The prompt path `/home/dani3l/Downloads/novaco panel/` is not on this machine. `AGENTS.md` says do not edit `docs/`, so client binaries were not copied into `docs/client-files/`. Sources used:

- A1 unlimited requests: client notes quoted in the master prompt («تعداد دفعات درخواست هر خدمت باید نامحدود باشه», «در بخش خدمات شما هیچ درخواستی ثبت نمی شود»).
- A3 call gating: client note quoted in the master prompt («چرا وقتی هنوز اطلاعات اولیه یک شرکت تأیید نشده، بهش اجازه مشاهده فراخوان ها رو میده؟»).
- A5 flags: `C:\Users\Alireza\Downloads\changes 5\پلتفرم.docx` — «ثبت درخواست دانش بنیانی و اعتبار مالیاتی در قسمت ساخت کد ورود برای شرکت تابعه اضافه شود».

## What changed

**A1.** A company may open any number of cases per service, including a second and third investment or knowledge-based request. The mandatory-request list is a reminder banner only («یادآوری درخواست‌ها» / «سایر خدمات همچنان در دسترس هستند.»). The dashboard always shows «درخواست جدید». Server `mandatory_first` and `duplicate_open_case` are gone.

**A2.** Save failures for company information map to Persian: `missing_answer`, `missing_conditional_answer`, `missing_file`, `financial_pdf_or_zip`. Subsidiaries must upload PDF or ZIP for `fin_y1` and `fin_y2`. A JPG shows «فایل باید PDF یا ZIP باشد» and the typed form stays on the page. A failed server save reloads state and restores the s2 draft.

**A3.** Calls, call files and call events stay hidden until company information is approved: `ast === 'ok'` for knowledge-based companies, `s2` for subsidiaries. Faculty may view calls with initial information. Enforced in the demo views and on the server (`callVisible`, `/api/state`, poster/RFP download, call events).

**A4.** Foresight stays once per company. A second start returns «برای آینده‌پژوهی قبلاً درخواست ثبت شده است». Server still answers `409 duplicate_foresight`.

**A5.** Subsidiary login codes store `need_kbp` and `need_tax`. Admin create/edit forms include the two flags. Registration copies them into `mand`. Per D2 they only feed the reminder banner.

## Files

- `src/app.js`
- `server/cases.js`, `server/records.js`, `server/auth.js`, `server/migrations/006-sub-kbp-tax.sql`
- `tests/e2e.js`, `tests/r6-access.js`, `tests/round6.js`, `tests/round3-forms-flows.js`, `tests/platform.js`
- `tests/server/r6-access.test.js`, `tests/server/api.test.js`, `tests/server/v5.test.js`
- `tests/fixtures/hand.pdf`
- `dist/novaco-portal.html`, `dist/novaco-portal-demo.html`, `dist/novaco-portal-api.html`

## Tests

`npm test` (build + e2e):

- every service walk ended `xok` (`tax-t4` stopped at `t4` as designed)
- `"errs":[null,0]`
- `r6access: 1`
- branches `{pass:125, fail:0}`

`npm ci --prefix server && npm run test --prefix server`:

```
tests 29
pass 29
fail 0
```

## Open questions

1. Production and design-preview `/version` both 404. Confirm the live hosts before the next package if screenshots still show UI that is not in `main`.
2. Client files were not copied into `docs/` (`AGENTS.md` read-only rule; prompt Linux path absent). Confirm whether `docs/client-files/` should be added in a later docs-only change.
3. D2 keeps mandatory flags as reminders. Confirm the client accepts that services are never locked.
4. WP-B through WP-H, then the WP-I tax-credit plan, are not in this branch.
