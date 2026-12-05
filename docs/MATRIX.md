# Requirement → source → agent matrix (each item verified against its source)
| # | Requirement | Source | Read as | Agent(s) | Difficulty |
|---|---|---|---|---|---|
| U1 | Need-assessment bug: cases vanish, experts vanish | voice note 4 | docx | 2 | **hard** (state/persistence debugging) |
| A1 | Subsidiary registration (a–ن) | اصلاحات…تابعه.pdf | text+image | 1 (forms), 2 (single-use code, username) | medium |
| A2 | Knowledge-based registration | اصلاحات…دانش بنیان_ها.pdf | text+image (screens) | 1,2 | medium |
| A3 | Non-knowledge-based = A2 minus black/blue & calls | voice note 2 | docx | 1,2 | easy |
| A4 | Faculty registration + 3 tables + approval view | اصلاحات…هیئت علمی.pdf | text+**image (8 pp.)** | 1,2 | medium |
| A5 | Expert accounts created by Novaco | ساخت اکانت متخصصن…pdf | text | 1,2 | easy |
| B | Shared data repository + datasheet | voice note 1 | docx | 2 (+3 css) | **hard** (touches every form) |
| C | Staff roles, manager/observer, Ahdaf supervisor, CEO | voice note 2 | docx | 2 (+3) | **hard** (permissions model) |
| D1–D2 | Foresight: dynamic per type, full text, drop «اسناد و مدارک پرونده» | voice note 3 | docx | 1 | medium; **BLOCKED: 3 Word questionnaires missing** |
| D3–D5 | Download files, meeting notes saved, calendar+time range, reject→back to upload | voice note 3 | docx | 2 (+1 flow) | medium |
| E1–E5 | Knowledge-based path: re-request, Form 1/2 on site, ticket loop, final result | voice note 5 + zips (فرم ۱، ۲) | docx | 1 (flows+forms), 2 (`chat`) | **hard** (new step kind) |
| F | First-batch 4 modes | voice note 6 + 9 PDFs | docx + images + text | 1, 2 | **hard** (largest rebuild) — see `FIRST-BATCH-SPEC.md` |
| G | Tech plans shop + request page + my orders | اصلاحات طرح…pdf | text+**image (7 pp.)** | 1,2,3 | medium |
| W | Calendar `d`, Rial `rl`, time range `tr`, multi-file `fm` | voice notes + A1 | docx | 2 | easy–medium |

## Round 3 forms and flows

| IDs | Requirement | Source |
|---|---|---|
| P001–P024 | Company and faculty call submission, proposal, status, corrections, review and scheduling | gpt-extract/calls-companies.md, calls-faculty.md, proposal-form.md |
| P025–P048 | Tax screening, commitment, routing, Form 9, expenses, certificate and allocation | gpt-extract/tax-credit.md |
| P049–P055 | Initial and follow-up visits, optional meeting, specialist file submissions and final RFP delivery | gpt-extract/needs.md |
| S5–S7 / answer 7 | Investment immediately available to registered subsidiaries | CLIENT-ANSWERS.md |
| B6 / answers 1–6, 8 | First-batch case files, party submission, contract and registration confidentiality | CLIENT-ANSWERS.md, FIRST-BATCH-SPEC.md |
