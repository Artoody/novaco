# Novaco R4 preview redeployment

## Plan

1. Inspect the preview’s source, triggers, and deployment history.
2. Repair the preview’s branch connection where available and deploy the current `r4/design` head.
3. Check public routes, payload size, the sound button, and demo sign-in at both viewport sizes.
4. Compare the other Railway services with the first deployment report.
5. Commit this report and four screenshots, then watch for that commit to trigger a deploy.

## Trigger investigation and manual deployment

The Railway dashboard showed source repository `Artoody/novaco`, no root-directory override, no watch-path rules, and **Wait for CI** off. The branch control displayed `main` with **Auto deploy unavailable** and **Could not load branches**. The repository picker returned **No repositories found - try a different search**. Its **Configure GitHub App** action opened GitHub’s sign-in page for the Railway App. The dashboard condition explains why automatic builds could not be relied on. The provider-side reason for the missing branch list could not be verified without authenticated GitHub App access. [Railway service settings](https://railway.com/project/20b3a9e4-e807-4873-b0cb-5d9d8f23edeb/service/ba5152e0-18c3-4d25-86d7-416fab2169e1/settings)

Railway history initially contained only the build of `28b2f002946bfa24e7283afb08f92666b393b19a`, deployment `d0cd2fd5-8ff6-48df-9bd4-60b04e4e16d1`. There were no deployment records for `e6f6c52` or `a5573c4`. The initial `/version` probe returned `HTTP 404 Not Found`.

I reconnected the preview’s GitHub source to `Artoody/novaco@r4/design` without pinning a commit. Railway manually built the current branch head, `14ef721051e1e234e00a625f37fff0a53f9b6821`, and recorded `SUCCESS` for deployment `307be3d7-df44-41f7-8ee5-cf6a5b642add`. After the reconnect, the dashboard still displayed **Auto deploy unavailable** and **Could not load branches**. GitHub App authorization is outside the preview’s service settings. [Public preview](https://novaco-r4-design-production.up.railway.app/)

## Live checks

| Check | Result | Observed |
| --- | --- | --- |
| `/version` | PASS | HTTP 200, `{"commit":"14ef721"}`, the short SHA of the deployed branch head. |
| `/health` | PASS | HTTP 200, `{"ok":true,"db":"ok"}`. |
| `/` and `/demo` | PASS | Both HTTP 200. |
| `/media/ui/ui-tap-1.mp3` | PASS | HTTP 200, `audio/mpeg`. |
| `/media/ui/success-submit.webp` | PASS | HTTP 200, `image/webp`. |
| `/media/photos/01.webp` and `/media/three.min.js` | PASS | Both HTTP 200. |
| Homepage size | PASS | 815,168 bytes uncompressed. The gzip transfer was 362,066 bytes. |
| Sound button, desktop and phone | PASS | One complete pill held «صدای رابط: خاموش». Clicking changed it to «صدای رابط: روشن». Desktop fetched `/media/ui/ui-toggle-1.mp3` and phone fetched `/media/ui/ui-toggle-2.mp3`, both HTTP 200. |
| Console and CSP, desktop and phone | PASS | Zero console errors and zero CSP violations. |
| Demo company sign-in, desktop and phone | PASS | `demo-company` opened the company dashboard. |

Headless Chromium ran at 1440 × 900 and 390 × 844 with `--use-gl=swiftshader --enable-webgl --ignore-gpu-blocklist --enable-unsafe-swiftshader`. An initial capture raced the home page’s DOM replacement and returned `Element is not attached to the DOM`. The repeat reacquired the row after hydration and produced all four screenshots.

## Screenshots

| Viewport | Sound off | Sound on |
| --- | --- | --- |
| Desktop | [Desktop sound off](r4-design-redeploy/desktop-sound-off.png) | [Desktop sound on](r4-design-redeploy/desktop-sound-on.png) |
| Phone | [Phone sound off](r4-design-redeploy/phone-sound-off.png) | [Phone sound on](r4-design-redeploy/phone-sound-on.png) |

## Existing Railway services

Each service was still on the same successful deployment ID recorded in the first report.

| Service | Deployment ID |
| --- | --- |
| Open WebUI | `eec4fef7-502c-4153-b815-c19d3fcf13e7` |
| OmniRoute | `b76c8351-17da-4edd-b609-9a35f041edbc` |
| Redis | `bd5c75a4-5ec0-49df-b4f5-ae5e16be64a8` |
| Lobe Chat | `d9404f1b-9e6e-49d5-a09e-e29b864fd967` |
| Novac Website | `a4da85d6-973a-491d-9438-2716dafb2313` |
| novaco-r4 | `c37ba39c-f657-49c8-8600-2640aed15bfb` |

## Report commit trigger proof

The live dashboard still reported **Auto deploy unavailable** before this report was published. The post-push proof is recorded in the delivered workspace copy, because the single GitHub commit under test must already exist before Railway can react to it.
