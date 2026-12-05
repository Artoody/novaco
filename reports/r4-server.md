# Novaco R4 server implementation

Branch `r4/server` starts at `35c5acf617e44b7871088b0968e56176deebc66a`, the merge of PR #1 into `main`. The implementation plan is in `server/PLAN.md`.

## Architecture

- `Dockerfile.r4` builds the portal with Python and runs the API on Node 20. Fastify serves the API build at `/` and the browser-only build at `/demo`. Opening the ordinary release or demo HTML from disk uses its existing browser-only storage.
- The API uses `better-sqlite3` with WAL and foreign keys. `server/migrations/001-initial.sql` defines accounts, sessions, profiles, cases, participants, case logs, meetings, calls, plans, orders, chats, messages, inbox, SMS, attachments, settings and audit records. The SQLite database lives at `/data/novaco.db`.
- Account passwords use bcrypt cost 12. The session cookie is Secure, HttpOnly and SameSite=Lax. The server stores its digest and extends the 12-hour idle window during authenticated requests. Mutations require the same-origin `X-Novaco: 1` header. Login limits are enforced per IP and username, with an additional per-IP ceiling.
- Case writes use real workflow definitions to check service eligibility, the current step, its actor, form fields and valid next stages. The server creates authoritative transition logs and inbox notices. A stale record version returns 409 and the browser reloads its visible snapshot.
- Server-sent events include record type and ID only for authorized sessions. The browser refreshes its authorized state through the same-origin API. Etebar 14 credential values stay encrypted in the browser and the server stores the encrypted envelope.
- Files use multipart uploads capped at 20 MB, format and signature checks, SHA-256 storage names and checked downloads. Attachment records retain the original filename and ownership independently of deduplication.
- The service takes a daily online SQLite backup and retains 14 calendar days. Uploaded files share the Railway volume. Database snapshots cover SQLite only. A complete recovery procedure must retain the matching attachment directory.

## Endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /`, `GET /demo`, `GET /health` | API portal, browser-only portal, DB health |
| `GET /api/me`, `GET /api/setup`, `POST /api/login`, `POST /api/logout` | Identity, admin setup status, sign-in and sign-out |
| `POST /api/otp`, `POST /api/register`, `POST /api/subs/verify` | Phone OTP, registration and subsidiary code verification |
| `POST /api/password/change`, `POST /api/password/reset` | Change a password or issue a temporary password |
| `POST /api/accounts`, `POST /api/subs` | Main admin provisions staff, support, specialists or subsidiary codes |
| `GET /api/state`, `PATCH /api/records`, `GET /api/events` | Authorized browser projection, versioned updates and SSE |
| `POST /api/files`, `GET /api/files/:id` | Authorized attachment upload and download |
| `GET/PATCH /api/sms/settings`, `POST /api/sms/score` | Main-admin SMS policy and deduplicated score run |

## Access rules

| Account | Case and record access |
| --- | --- |
| Company or faculty | Own profile and cases, plus explicitly linked cases. May act on a current applicant step as owner, or on first-batch Form 3 as the linked party. First-batch eligible company names and IDs have a limited selection directory. |
| Novaco service expert | Read assigned services and write their current Novaco steps. Service managers and observers have read access to assigned services. |
| Ahdaf supervisor and CEO | Read-only access across service cases. |
| Need-assessment specialist | Read assigned need-assessment cases and submit their own specialist step or meeting readiness. |
| Support | Read and reply to support threads, and manage its corresponding inbox state. |
| Main admin | Novaco service authority, account provisioning and review, password resets and SMS policy. |

## Verification

- `npm test` on the existing demo suite passed 112/112 workflow branches and the A1–A12 platform checks. The release-build checks passed. Browser errors were `[null,0]`. Existing tests were left intact.
- `node --test tests/server/*.test.js` passed eight tests. Fastify inject covered login, CSRF, rate limiting, role visibility and forbidden writes, optimistic concurrency, upload and download access, OTP expiry and attempt limits, password reset and plaintext scans, support chat, SMS settings and an online SQLite backup.
- The Playwright API test used two independent browser contexts. A company submitted tax-credit screening and uploaded a signed-commitment fixture. The Novaco expert received the decision-stage queue entry without reloading and approved it. The company received the decision in its inbox through SSE. Each cross-device wait was bounded to five seconds.
- The local run used installed Chrome and the workspace Python shim for the existing build command. Railway builds its own Node 20 image.

## Deployment

`novaco-r4` is live in OmniRoute production, pinned to server commit `0812ce9f6a5be2035e0226f11bd7ddcd49ad3ddb`. Railway reported deployment `SUCCESS` and showed the `novaco-r4-data` volume mounted at `/data`. The original Novac Website and the project's other services were outside the deployment.

Public HTTPS verification returned 200 for `/`, `/demo`, `/health`, `/api/me`, `/api/setup` and `/api/state`. `/health` returned `{"ok":true,"db":"ok"}`. The API flag was present on `/`, the demo was browser-only, and the initial state had no seeded accounts or cases. Admin bootstrap remains available to the Railway operator.

[Novaco R4](https://novaco-r4-production.up.railway.app)

## Client decisions and activation

- Password visibility becomes account names and usernames plus a main-admin reset button. It returns a temporary password once and forces a change. Stored credentials and account read APIs use hashes or omit credential material. First admin setup requires the operator token in the new service's Railway variables.
- The default SMS provider records messages. Public phone verification requires the live provider and OTP template, so production registration is gated until they are configured. Demo OTP and seeded accounts are disabled on Railway. The Kavenegar integration is implemented and provider credentials and delivery are pending. The server covers phone OTP. The legacy demo's separate email codes are outside production registration.
- Score SMS uses the configured monthly or quarterly Persian calendar period and selected CEO/R&D recipients. Confirm the provider, sender and template policy with the client. The SQL backup schedule retains 14 days on the service volume. Confirm the off-volume recovery policy and attachment retention.
- No existing browser-local records were imported. Release acceptance covered the tax-credit scenario in API mode. Other services kept their browser-only test coverage, plus server permission and transition checks.

Environment variable names include `PORT`, `DATA_DIR`, `ADMIN_SETUP_TOKEN`, `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_OTP_TEMPLATE`, `SMS_SENDER`, `DEMO_OTP`, `SEED_DEMO` and `RAILWAY_DOCKERFILE_PATH`.

References: [Railway Dockerfile configuration](https://docs.railway.com/builds/dockerfiles), [Railway volumes](https://docs.railway.com/volumes), [Kavenegar REST documentation](https://kavenegar.github.io/kavenegar_en/).

## Test output

```text
npm test: branches 112/112, platform A1–A12 ok, release checks passed, errs [null,0]
node --test tests/server/*.test.js: tests 8, pass 8, fail 0
```
