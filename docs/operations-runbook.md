# Operations runbook

## Service objectives

- Readiness success: 99.9% monthly, excluding planned maintenance.
- Authenticated API p95 latency: under 500 ms at the agreed design load.
- Critical advisory publish p95: under 2 seconds, measured end to end.
- Recovery time objective: 30 minutes. Recovery point objective: 5 minutes for PostgreSQL.
- Expired ticket registrations removed within 24 hours.

These are targets until load, failover, and restore exercises produce measured evidence.

## Deploy

1. CI must pass backend quality, PostgreSQL integration, dependency audit, full lint, and full build.
2. Build an immutable image from `Dockerfile`; scan it and record its digest.
3. Run `npm run config:check` against deployment secrets without printing their values.
4. Take/verify a database recovery point, then run `npm run db:migrate` once as a release job.
5. Roll out gradually. Require `GET /api/health` to return 200 before accepting traffic.
6. Verify login, one read-only API, metrics, and error rate. Remove `OPS_ACCESS_KEY` after bootstrap.

## Rollback

Roll back the application image first. Do not edit or delete an applied migration: checksums deliberately reject that. All schema changes must be backward-compatible for at least one application version. If a destructive data correction is unavoidable, stop traffic, capture a recovery point, use a reviewed forward migration, and verify row counts plus audit records.

## Scheduled maintenance

Call `POST /api/ops/maintenance` from protected server automation with `x-maintenance-secret` at least hourly. Alert if it fails twice or if the oldest expired ticket/session exceeds 24 hours. Rotate the maintenance secret after suspected exposure.

## Incident triage

1. Confirm scope using request/error rate, latency, PostgreSQL health, connection saturation, and upstream dependency status.
2. Preserve logs and audit events; never paste tokens or personal data into the incident channel.
3. If credentials may be exposed, rotate provider and maintenance secrets, revoke affected sessions/accounts, and retain evidence.
4. If PostgreSQL is unhealthy, stop mutations rather than falling back to browser state. The API intentionally returns 503.
5. For erroneous advisories, an ops lead clears the advisory and publishes a correction. AI-generated guidance never authorizes emergency action.
6. Record timeline, customer impact, root cause, and corrective owners in a blameless post-incident review.

## Backup and restore

Use encrypted managed PostgreSQL backups with point-in-time recovery matching the five-minute RPO. Quarterly, restore into an isolated environment, run migrations, execute the integration test, compare critical table counts, and record achieved RTO/RPO. A configured backup without a successful restore test is not considered evidence.

## Local backend environment

Start PostgreSQL with `docker compose -f compose.dev.yml up -d postgres`, use a local `DATABASE_URL` with `DATABASE_SSL=disable`, run migrations, then tests. Integration tests refuse to truncate any database whose name does not end in `_test` or `-test`.
