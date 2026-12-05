# Novaco (نواکو) portal — project guide for AI agents

Persian (RTL) innovation portal for the Ahdaf holding. Single-file HTML, vanilla JS, **no libraries, no backend**. Everything lives in browser localStorage (demo). Audience is 40+, so **light theme only**.

## Client material (source of truth)
All client files (PDFs, forms, voice-note text) are in `docs/`. Read `docs/README.md` first. Before changing any form or workflow, check the matching file there and cite it in your report. Do not edit `docs/`.

## How it is built
`src/*` → `python3 tools/build.py` → `dist/novaco-portal.html` (the release deliverable; fonts are embedded) and `dist/novaco-portal-demo.html` (same build with test shortcuts, used by `npm test`).
Run `npm install && npx playwright install chromium` once. Then **`npm test`** (build + full e2e). It must print `"errs":[null,0]` and every case ending `xok`. **Never finish a task with a failing or unrun test.**

## Files (each has one purpose)
| File | What | Edit when |
|---|---|---|
| `src/forms.js` | `FORMS` — every form as data | add/change/remove form fields |
| `src/flows.js` | `ROLES`, `ACCESS`, `SV` — every service workflow as data | change steps, who acts, access per role |
| `src/app.js` | engine + views + actions | new behaviour/screens |
| `src/shell.html` | page shell + ALL CSS | visual design |
| `src/doc.html` | Persian flow narrative shown in «نقشه فرایندها» | docs only |
| `src/fonts.css` | Estedad font base64 — **never edit** | — |
| `tests/e2e.js` | Playwright run through all roles/services | when flows change |

## Data formats (do not break)
- Form field: `[label, type, options, flags, key, showIf]`. Types: t n m e nid pw ta s r c y f d tb h nda, plus `rl` (Rial, 3-digit grouping, class `.money`), `tr` (time range از/تا, class `.tr`), `fm` (any number of files, class `.fm`). Type `d` is a Jalali calendar popup (class `.cal`), not free text. Flags: `*` required, `b` blue (legacy), `w` full width. `showIf` = `"key=value"`. Keep keys stable — saved data and the shared repository use them. The same `key` is stored once per user and prefilled later (class `.ro`, editable on profile / registration only). `regc` aliases: `name`→`co_name`, `mob`→`rd_mob`, `mail`→`rd_mail`, `mob2`→`liaison_mob`.
- Workflow step: `[id, actor, kind, title, extras]`. actor: `u` user / `n` Novaco / `x` experts / `-` end. kind: form meet do dec video team review pick chat end. `chat` is an unlimited Novaco/company ticket thread; `o` options end the loop. extras: `f` form id, `o` options `[[label,nextId]]`, `next`, `auto`, `pub`. Every `next`/option target must be an existing step id; every `f` must exist in `FORMS`. A form step is shown only to the actor who fills it.
- Access matrix `ACCESS`: sub:[kbp,fore,fb,tax,inv,need,plans], kb:[call,fore,fb,tax,need,plans], nkb:[kbp,fore,tax,need], fac:[call].
- DB (`np-db`): users, experts, cases, opps, plans, subs, calls. Case: `cur, vis, log, d, meet, xs, team, ready, docs, dr`. **If you change a saved shape, keep old data readable** (or bump `KEY`).

## Hard rules
1. UI text is Persian. Use Persian digits via `fa()`. Do **not** use "·" (Estedad renders it like a Persian zero) — use "،".
2. RTL: use logical CSS (`margin-inline-start`, etc.), test mobile (390px) and desktop.
3. No new dependencies, no network calls, no CDN. Must work from `file://`.
4. Colors/spacing only via the CSS variables at the top of `shell.html`.
5. Round 3: subsidiaries can start investment as soon as the account exists. Keep `invGate` permissive and enforce eligibility through `ACCESS` and the start action.
6. Test shortcuts (OTP `1234`, admin password `admin`, sample code `1001/1234`, sample calls, «پر کردن نمونه», demo-data reset) exist only when `TEST_MODE` is true. `tools/build.py` writes `dist/novaco-portal.html` (release, `TEST_MODE=false`: random OTP shown in a demo-SMS box, admin sets a hashed password on first login, no sample data) and `dist/novaco-portal-demo.html` (tests and walkthroughs). Gate any new shortcut on `TEST_MODE`; `tests/release.js` checks the release file.
7. Do not touch another agent's files (see `AGENT_TASKS.md`). If you need a change there, say so in your report.
8. Small, additive changes. Do not rewrite working code to "clean it up".

## Reports
Write the full report to `reports/<agent>-<topic>.md` (what changed, files, test result, open questions). In chat reply only the file path + one line.

## GitHub workflow
After the Round 3 baseline, use a separate `r3/<topic>` branch for each task and open a pull request into `main`. Never push directly to `main`.

## Round 3 shared engine functions

- `notify(uid, title, txt, caseId)` appends an unread inbox entry and demo SMS record. The caller calls `save()` after the domain change and notification.
- `zipFiles([{name,data}])` returns an `application/zip` Blob. Paths are unique relative UTF-8 names, and data accepts text, ArrayBuffer or a typed array. Entries use store compression and CRC-32.


## Round 3 shared controls

- `parseMoney` returns ungrouped ASCII digits and `fmtMoney` displays Persian digits with `/` grouping. `d` uses the existing Jalali popup. `tr` stores `HH:MM-HH:MM` and reads earlier ranges.
- `dlText(name,mime,text)` downloads generated text. `exportCsv(rows,name)` uses UTF-8 BOM, CSV cell quoting and formula escaping.
- `tb` may use `repeat`, `requiredCells` and the `rl`/`ck` column types. Table values keep the same array structure.
