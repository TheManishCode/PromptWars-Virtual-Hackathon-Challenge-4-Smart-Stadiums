# StadiumSense backend: actions you must complete

The application code cannot perform these infrastructure and organizational steps for you. Complete them before calling the system production-ready. Do not put any value from this checklist into frontend code, browser storage, screenshots, commits, or chat messages.

## 1. Provision PostgreSQL

- Use a managed PostgreSQL service on a private network where possible.
- Enable encryption at rest, automated backups, point-in-time recovery, deletion protection, and database monitoring.
- Create a dedicated application database/user with access only to the StadiumSense schema. Do not use the provider's owner/superuser account at runtime.
- Require TLS. `DATABASE_SSL=disable` is only for a trusted local development database.
- Set `DATABASE_URL`, `DATABASE_SSL=require`, and an appropriate `DATABASE_POOL_SIZE` in the deployment secret manager.
- Run `npm run db:migrate` from a protected deployment job. The runner records checksums and refuses to run if an already-applied migration was edited.

## 2. Configure canonical-origin and proxy security

- Set `PUBLIC_APP_ORIGIN` to the exact external HTTPS origin, for example `https://stadiumsense.example`. Do not include a path or trailing slash.
- Determine which header your hosting provider guarantees contains the client IP. Set `CLIENT_IP_HEADER` to that header.
- If using `x-forwarded-for`, confirm the actual proxy chain and set `TRUSTED_PROXY_HOPS`. Do not guess: an incorrect value can combine all users into one limit bucket or trust attacker-supplied values.
- Generate a private random `RATE_LIMIT_IP_SALT`. Rotating it safely resets rate-limit identities.
- Configure the load balancer/WAF to reject API request bodies larger than 512 KiB, enforce HTTPS, and replace—not blindly forward—trusted proxy/IP headers.

## 3. Bootstrap the first operations lead

- Generate a high-entropy `OPS_ACCESS_KEY` in your secret manager.
- Use it only from a protected administrator machine or deployment job to call `POST /api/ops/invitations` with role `ops_lead`.
- Deliver the returned single-use invitation token through the organizer's approved email/identity channel.
- Redeem the invitation and verify `GET /api/auth/session` reports `role: "ops_lead"`.
- Remove or rotate `OPS_ACCESS_KEY` after bootstrap. Normal staff APIs do not accept it; future invitations can be created by a signed-in ops lead.
- Never add an ops-key input back to the frontend.

## 4. Configure cleanup automation

- Generate a separate `MAINTENANCE_SECRET`; do not reuse the bootstrap or database credential.
- Schedule a server-to-server `POST /api/ops/maintenance` with the secret in `x-maintenance-secret`.
- Run it at least daily. It removes expired sessions, invitations, fan ticket registrations, and stale rate-limit rows.
- Alert on repeated cleanup failures.

## 4A. Connect authoritative crowd telemetry

- Generate a separate `OCCUPANCY_INGEST_SECRET` and store it only in the application runtime and trusted crowd-counter gateway.
- Have that gateway send the complete eight-zone snapshot, source label, and observation timestamp to `POST /api/occupancy` with `x-occupancy-secret`.
- Set `OCCUPANCY_MAX_AGE_SECONDS` to the maximum age that venue safety leadership accepts (10-600 seconds; default 120).
- Monitor snapshot age and 401/400 ingest failures. Fan routing and operational drafting intentionally return 503 when the snapshot is incomplete or stale.
- Never call the ingest endpoint from browser JavaScript and never expose its secret to the frontend.

## 5. Set privacy and retention policy

- Choose `TICKET_RETENTION_DAYS` with the event privacy/legal owner; the API clamps it to 1–30 days.
- Publish the purpose, retention period, volunteer access rules, deletion mechanism, and privacy contact before collecting fan data.
- Do not enable government-ID or selfie collection in StadiumSense. Use the organizer's roster or an approved hosted identity provider if stronger proofing is legally required.
- Restrict database and backup access to the smallest operational group. Include backups in deletion/retention policy.
- Define retention separately for incidents, advisories, and audit events; those records are intentionally not auto-deleted by the ticket cleanup policy.

## 6. Manage secrets correctly

- Store `DATABASE_URL`, AI/provider keys, `OPS_ACCESS_KEY`, `MAINTENANCE_SECRET`, `OCCUPANCY_INGEST_SECRET`, and `RATE_LIMIT_IP_SALT` in the cloud secret manager, not `.env.local` in production.
- Give the runtime identity access only to the secrets it needs.
- Rotate provider/database/automation credentials on a documented schedule and immediately after suspected disclosure.
- Verify CI logs, crash reports, analytics, and support tooling never capture invitation tokens, management tokens, cookies, authorization headers, or database URLs.

## 7. Configure monitoring and alerts

- Monitor `GET /api/health`; production returns 503 when required security configuration or PostgreSQL is unavailable.
- Alert on elevated 401, 403, 409, 429, and 503 rates; repeated invitation failures; unusual ticket lookups; volunteer suspension/revocation; and advisory publication.
- Export security logs to append-protected centralized storage. Database audit records and application security logs serve different purposes; retain and protect both.
- Monitor database connection saturation, slow queries, storage growth, backup health, and migration failures.

## 8. Complete deployment validation

Run in CI against an isolated PostgreSQL database:

```text
npm ci
npm audit
npm run config:check
npm run db:migrate
npm run typecheck:backend
npm test
npm run test:integration
npm run lint
npm run build
npm run test:e2e
```

Also perform:

- Migration test from an empty database and from the previous released schema.
- Concurrent task-claim and incident-cluster tests.
- Session revocation, expired invitation, role escalation, CSRF/origin, rate-limit, and fan-data deletion tests.
- Load testing at expected match-day concurrency.
- Dependency/SAST/secret scanning in CI and an independent penetration test before real fan or volunteer data is accepted.
- Enable GitHub code scanning so the included CodeQL workflow can upload results; enable repository secret scanning and push protection.
- Backup restore rehearsal—not merely confirmation that backups exist.

## 9. Complete the frontend integration

Follow `CLAUDE.md`. The frontend must use the server APIs and HttpOnly session, remove simulated verification and ops-key browser storage, add consent/deletion UX, and resolve the currently missing imported sections. The backend is intentionally unable to make those UI changes without violating the frontend ownership boundary.
