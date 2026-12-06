# Novaco R4 implementation plan

- Base the branch on the merged PR #1 commit in main. Build a separate server package and additive API build. Keep the current release and demo entry points.
- Define SQLite migrations, normalized relationships, session and OTP storage, access policy and audit logging. Reuse the versioned workflow definitions from the checked-out project to validate current-step writes and canonicalize events. Treat the browser's DB shape as a projection.
- Expose authenticated state, validated record updates, secure password lifecycle, attachments and SSE. Group client integrations under R4 API entry points. Keep Etebar credentials encrypted in the browser.
- Add contract, policy and persistence tests with Fastify inject plus an HTTPS-equivalent two-browser-context test. Keep deployment gated on a successful demo and API verification.
- Deploy only the new novaco-r4 service with the /data volume. Protect initial admin setup with a one-time operator token. Keep demo seeds opt-in. Test health and isolation before opening the pull request.

Primary risks are accepting client-generated authority fields, exposing private case data in compatibility projections, stale writes and retry races, public first-admin takeover, and unsupported email/SMS delivery assumptions. The server validates roles, canonical transitions and visibility independently of UI controls.
