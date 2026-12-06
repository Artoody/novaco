# Novaco Round 4 merge and rollout

## Plan

1. Record the branch heads and verify that `r4/design` includes both prerequisite branches.
2. Verify mergeability and merge PRs #2, #3, and #4 in that order.
3. Test the merged `main` and verify the tracked build outputs in a fresh clone.
4. Verify and create a SQLite snapshot before switching `novaco-r4` to `main`.
5. Check the live API, database continuity, and desktop and phone browser flows.
6. Compare other Railway deployments and publish the report with screenshots.

## Branch heads and merge commits

| Branch | Head before merge |
| --- | --- |
| `main` | `35c5acf617e44b7871088b0968e56176deebc66a` |
| `r4/assets` | `72145f2df34f7fc0acbbb9cb6f0564e62aa738b5` |
| `r4/server` | `e42c852a4c41bafa28fb82a6018552f2f00f8e8e` |
| `r4/design` | `7b4028b108af0ad6c454d9ad423455f5c12a8124` |

Both `git merge-base --is-ancestor` checks passed. GitHub briefly reported stale mergeability immediately after an earlier merge. I waited for its updated merge preview and checked that the preview’s parents were the current `main` and the expected PR head. Local merge simulation also succeeded. All three PRs used normal merge commits.

| PR | `main` before | Merge commit |
| --- | --- | --- |
| [#2](https://github.com/Artoody/novaco/pull/2) | `35c5acf617e44b7871088b0968e56176deebc66a` | `9b7cdc4febff397103795c60ff8195c4011a6820` |
| [#3](https://github.com/Artoody/novaco/pull/3) | `9b7cdc4febff397103795c60ff8195c4011a6820` | `068cbd037c07297192de4dd3111c5ce49215f6c0` |
| [#4](https://github.com/Artoody/novaco/pull/4) | `068cbd037c07297192de4dd3111c5ce49215f6c0` | `5e352047dfa22fccdaeb868d37b3898779d8fd8e` |

## Local verification

- `npm install` completed in a fresh clone. `npx playwright install chromium` completed with a workspace-local copy of the matching Chromium cache.
- `npm test` exited 0 with `"errs":[null,0]`, **112/112** workflow branches, no branch failures, and a passing `release` block.
- `npm ci --prefix server` succeeded after moving the npm cache into the workspace. The initial install failed with `EPERM: operation not permitted, rename` while caching the `better-sqlite3` Windows binary.
- `node --test tests/server/*.test.js` passed **8/8** after generating all browser build assets. The browser test started before the first full build timed out at `[data-a=login]`; a rerun with the built assets passed.
- A separate `python3 tools/build.py` produced all three tracked HTML files with exact byte matches to `HEAD` and ended with clean Git status. On the first rebuild Git for Windows marked two files dirty due to CRLF checkout metadata. I refreshed the index from the byte-identical tracked blobs and rebuilt, with nothing staged.

## Railway before rollout

- Service `novaco-r4`, environment `production`. Source `Artoody/novaco`, branch `r4/server`, pinned at `0812ce9f6a5be2035e0226f11bd7ddcd49ad3ddb`. Deployment `c37ba39c-f657-49c8-8600-2640aed15bfb`.
- Build file `Dockerfile.r4`. Volume `novaco-r4-data` at `/data`, ID `423cc47f-3401-43a7-9a73-70a11af36771`.
- Variable names `ADMIN_SETUP_TOKEN`, `DATA_DIR`, `DEMO_OTP`, `RAILWAY_DOCKERFILE_PATH`, `SEED_DEMO`, `SMS_PROVIDER`.
- Railway’s file browser showed the existing daily backup `/data/backups/novaco-20261206.db`. I created `/data/backups/novaco-pre-r4-main-2026-12-06T20-25-48-528Z.db` using SQLite’s online backup API. The new file was 200,704 bytes, returned `ok` from `PRAGMA quick_check`, and held zero accounts, matching the independently queried active database count before the change.
- Before merging, Railway reported `Auto deploy unavailable` for `novaco-r4-design`. Its active deployment came from `r4/design`. The preview already had a failed `main` attempt in its history from before this task.

## Railway after rollout

- `novaco-r4` was manually deployed from `Artoody/novaco@main`, pinned to merge commit `5e352047dfa22fccdaeb868d37b3898779d8fd8e` so the report commit would not change the live version. Railway deployment `ba95d927-3e3d-4761-a560-cb336cb6e3cf` reached `SUCCESS`.
- Railway returned the same `Dockerfile.r4`, volume and mount, domain records, and variable names as before. [Live Novaco R4](https://novaco-r4-production.up.railway.app/)

## Verification

| Check | Result | Observed |
| --- | --- | --- |
| `GET /version` | PASS, live | HTTP 200, `{"commit":"5e35204"}`. |
| `GET /health` | PASS, live | HTTP 200, `{"ok":true,"db":"ok"}`. |
| `GET /` and `/demo` | PASS, live | Both HTTP 200. |
| Requested assets | PASS, live | `/media/photos/01.webp`, `/media/three.min.js`, and `/media/ui/ui-tap-1.mp3` all returned HTTP 200. |
| Database continuity | PASS, live | SQLite `quick_check` returned `ok`. Counts for accounts, cases, files, and subsidiary codes were each zero in both the pre-deploy snapshot and the live database after rollout. |
| Public home, universe, and login screen | PASS, live | At both viewport sizes the photo panel rendered, the header opened `#uni.on` with the WebGL galaxy, the close control closed it, and the login screen displayed its landscape, typing text, and password eye. |
| Console and CSP | PASS, live | Zero console errors and CSP violations at both viewport sizes. |
| Authenticated dashboard and navigation | PASS on isolated build. Live login unverified. | The production database had zero accounts. I ran the authenticated checks on the identical merge commit with a fresh seeded SQLite database. The desktop dock opened by default. The phone dock started collapsed and opened via `.dk-cover`. The gear opened `.dk-panel`, and the floating back button returned from the inbox to the dashboard. |

Chromium ran headless at 1440 × 900 and 390 × 844 with `--use-gl=swiftshader --enable-webgl --ignore-gpu-blocklist --enable-unsafe-swiftshader`.

## Screenshots

| View | Desktop | Phone |
| --- | --- | --- |
| Home, live | [Home desktop](r4-main-merge/home-desktop.jpg) | [Home phone](r4-main-merge/home-phone.jpg) |
| Dashboard and dock, isolated seeded build | [Dashboard desktop](r4-main-merge/dashboard-desktop.jpg) | [Dashboard phone](r4-main-merge/dashboard-phone.jpg) |
| Universe, live | [Universe desktop](r4-main-merge/universe-desktop.jpg) | [Universe phone](r4-main-merge/universe-phone.jpg) |

## Other Railway services

| Service | Deployment ID during this rollout |
| --- | --- |
| Open WebUI | `eec4fef7-502c-4153-b815-c19d3fcf13e7` |
| OmniRoute | `b76c8351-17da-4edd-b609-9a35f041edbc` |
| Redis | `bd5c75a4-5ec0-49df-b4f5-ae5e16be64a8` |
| Lobe Chat | `d9404f1b-9e6e-49d5-a09e-e29b864fd967` |
| Novac Website | `a4da85d6-973a-491d-9438-2716dafb2313` |
| novaco-r4-design | Active `307be3d7-df44-41f7-8ee5-cf6a5b642add`, from `r4/design`. Latest history entry `505b378f-4ad3-448f-97e1-28d400fe613c` was a failed attempt that predated this rollout. |

The first five deployment IDs match the original R4 preview report. The preview’s active deployment and failed history entry were the same before and after this rollout. The preview still returned `14ef721` from `/version`.
