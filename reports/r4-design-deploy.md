# Novaco R4 design preview deployment

## Plan

1. Verify the source branch and record the existing Railway deployments.
2. Create the preview service with a dedicated data volume and service variables.
3. Connect the design branch and publish a Railway domain for the preview.
4. Verify public routes, rendering, browser interactions, and demo sign-in.
5. Compare the existing Railway services with the pre-deploy snapshots.
6. Publish this report and four screenshots in one report-only commit.

## Deployment

- Service `novaco-r4-design` in `OmniRoute / production`.
- Public preview [novaco-r4-design-production.up.railway.app](https://novaco-r4-design-production.up.railway.app/).
- Source `Artoody/novaco`, branch `r4/design`, with auto-deploy on push enabled. [Design branch](https://github.com/Artoody/novaco/tree/r4/design)
- Verified source commit `28b2f002946bfa24e7283afb08f92666b393b19a`, Railway deployment `d0cd2fd5-8ff6-48df-9bd4-60b04e4e16d1` (`SUCCESS`). The Dockerfile was `Dockerfile.r4`.
- New volume `novaco-r4-design-data`, mounted at `/data`.
- Service variable names `ADMIN_SETUP_TOKEN`, `RAILWAY_DOCKERFILE_PATH`, `SMS_PROVIDER`, `DEMO_OTP`, `SEED_DEMO`.

## Public checks

| Check | Result | Observed |
| --- | --- | --- |
| `GET /health` | PASS | HTTP 200, `{"ok":true,"db":"ok"}`. |
| `GET /` | PASS | HTTP 200. The HTML contains `window.NOVACO_API="/api"`. |
| `GET /demo` | PASS | HTTP 200. The browser-only build contains `const TEST_MODE=true;` and has no API bootstrap marker. |
| `GET /media/photos/01.webp` | PASS | HTTP 200, 50,380 bytes. |
| `GET /media/three.min.js` | PASS | HTTP 200, 603,445 bytes. |
| Homepage HTML under 1 MB | FAIL for uncompressed HTML | 1,034,857 bytes uncompressed, 34,857 bytes over the decimal 1 MB target. The gzip transfer was 515,999 bytes. |
| First paint | MEASURED | 800 ms on the first desktop run, 1,028 ms on the desktop repeat, and 768 ms on phone. Read from Chromium’s `first-paint` entry for the first navigation in each fresh browser context. |
| Home visuals | PASS at both sizes | The landscape dissolved into dots. The dot map showed ماسال، گیلان. Four role cards and eight service icons appeared. |
| Universe controls | PASS at both sizes | The header’s `[data-a=uni]` opened `#uni.on` and drew the WebGL galaxy. `[data-a=unix]` closed it. |
| Login visuals and controls | PASS at both sizes | The full-width landscape canvas, typing text, and password eye appeared. The eye toggled password visibility in both directions. |
| Console and CSP | PASS at both sizes | Zero console errors and zero CSP violations. Desktop Chromium reported the performance warning `GPU stall due to ReadPixels`. |
| Demo company sign-in | PASS | `demo-company` opened the company dashboard. |

Chromium ran headless at 1440 × 900 and 390 × 844 with `--use-gl=swiftshader --enable-webgl --ignore-gpu-blocklist --enable-unsafe-swiftshader`.

The initial public probe returned `HTTP 502 Bad Gateway` with `Application failed to respond`. The new domain initially targeted port 3000, and the deploy log showed the server listening on port 8080. After correcting that domain’s target port to 8080, all five routes returned HTTP 200.

## Screenshots

| View | Desktop | Phone |
| --- | --- | --- |
| Home, full page | [Home desktop](r4-design-deploy/home-desktop.jpg) | [Home phone](r4-design-deploy/home-phone.png) |
| Universe | [Universe desktop](r4-design-deploy/universe-desktop.jpg) | [Universe phone](r4-design-deploy/universe-phone.png) |

## Existing services

Railway returned the same deployment IDs, exposed configuration, domain records, volume mounts, and variable names before and after the preview deployment.

| Service | Deployment ID before and after |
| --- | --- |
| Open WebUI | `eec4fef7-502c-4153-b815-c19d3fcf13e7` |
| OmniRoute | `b76c8351-17da-4edd-b609-9a35f041edbc` |
| Redis | `bd5c75a4-5ec0-49df-b4f5-ae5e16be64a8` |
| Lobe Chat | `d9404f1b-9e6e-49d5-a09e-e29b864fd967` |
| Novac Website | `a4da85d6-973a-491d-9438-2716dafb2313` |
| novaco-r4 | `c37ba39c-f657-49c8-8600-2640aed15bfb` |
