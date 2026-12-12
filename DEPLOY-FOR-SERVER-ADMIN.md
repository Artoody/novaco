# Novaco R4 — deployment notes for the server admin

Single Node 20 service (no external database; SQLite on a persistent folder). Serves the portal and the API on one port.

## Fastest way: Docker
    docker build -f Dockerfile.r4 -t novaco-r4 .
    docker run -d --name novaco-r4 -p 3000:3000 -v novaco-data:/data \
      -e ADMIN_SETUP_TOKEN=<random string, 32+ characters> \
      -e SEED_DEMO=1 -e DEMO_OTP=1 -e SMS_PROVIDER=log \
      novaco-r4
(Docker 23+ may need DOCKER_BUILDKIT=1 for the .dockerignore next to Dockerfile.r4; otherwise copy Dockerfile.r4.dockerignore to .dockerignore.)

Put it behind HTTPS (nginx/Caddy/Traefik) and proxy to port 3000. Session cookies are Secure, so plain http will not keep a login.

## Without Docker
    python3 tools/build.py            # builds dist/
    npm ci --omit=dev --prefix server # needs python3, make, g++ for better-sqlite3
    DATA_DIR=/var/lib/novaco NODE_ENV=production PORT=3000 node server/index.js

## Environment variables
- DATA_DIR   persistent folder for the database, uploads and daily backups (default /data). Keep it on a real volume.
- PORT       default 3000.
- ADMIN_SETUP_TOKEN  required to create the first admin, at least 24 characters. Keep it secret.
- SEED_DEMO=1  creates demo data (demo login: demo-company / novaco-demo-2026). Turn off for real use.
- DEMO_OTP=1 simulates all registration deliveries locally and returns codes to the browser. Disable it for real accounts.
- OTP_EMAIL_URL and OTP_EMAIL_TOKEN configure a trusted HTTPS email relay for registration. The service sends an authenticated POST with a Bearer token and JSON containing to, code and contact (rd, liaison or faculty). The relay must send the code to that address and return a 2xx response. Keep tokens and codes out of logs.
- With demo codes disabled, both the email relay and the SMS provider below are required before registration can proceed. Test both recipients on each channel before enabling public registration. Codes expire in five minutes. Resending replaces the previous challenge for the same contacts.
- SMS_PROVIDER  log (default, no real SMS) or kavenegar; with kavenegar also SMS_API_KEY, SMS_SENDER, SMS_OTP_TEMPLATE.

## Checks
- GET /health -> {"ok":true,"db":"ok"}
- GET /version -> commit id ("local" outside Railway)
- GET / portal, GET /demo demo build.

## Tests (optional)
    npm install && npx playwright install chromium && npm test
    npm ci --prefix server && node --test tests/server/*.test.js
