# Threat model

## Protected assets

Volunteer identities and roles, fan contact/seat details, operational incidents and advisories, authentication credentials, audit history, provider keys, and service availability.

## Threats and controls

| Threat | Existing control | Required operating control / residual risk |
|---|---|---|
| Stolen or fixed session | Random opaque token, hash at rest, HttpOnly/SameSite=Strict/Secure production cookie, 12-hour server expiry, rotation on redemption | Terminate sessions after suspected compromise; add enterprise SSO/MFA before high-risk venue deployment |
| Forged volunteer verification | Organizer-roster invitation, one-time hashed token, server-side status on every request | Organizer must validate roster identity out of band; invitation delivery channel remains an organizational risk |
| Privilege escalation | Role checks at each protected handler; bootstrap key is invitation-only; staff create tasks | Review authorization matrix whenever an endpoint is added |
| CSRF/cross-origin mutation | Exact configured origin, `Sec-Fetch-Site` rejection, SameSite=Strict cookie | Reverse proxy must preserve `Origin`; non-browser automation is limited to explicit header credentials |
| Credential/database disclosure | Secrets remain server-side; sensitive token responses are `no-store`; credentials are hashed | Use a managed secret store, TLS to PostgreSQL, encrypted backups, and a least-privilege database role |
| Ticket enumeration/privacy leak | Exact order reference plus last four digits, verified-volunteer session, rate limit, access audit | Treat returned phone/seat data as confidential; consider field-level encryption if compliance scope requires it |
| Replay/race conditions | Invitation row lock and consume; conditional task transitions; transactional audit | Management tokens remain valid until deletion/expiry; protect the original response channel |
| Rate-limit bypass/outage | PostgreSQL-shared counters and fail-closed 503 | Configure the actual trusted proxy topology; database pressure can reduce availability |
| Forged/stale crowd readings | Dedicated ingest secret, complete allowlisted snapshots, timestamp window, monotonic upsert, server-side freshness requirement | Protect and rotate the gateway secret; monitor sensor quality and snapshot age; this code cannot attest physical sensor calibration |
| Audit tampering | Append-only application behavior and attributable actors | Restrict DB permissions; export audit events to immutable centralized logging before production |
| Dependency/supply-chain compromise | Lockfile, `npm ci`, audit gate, Dependabot, read-only CI token | Pin container image digests and GitHub actions to commit SHAs for a regulated environment |
| Upstream AI unsafe output | Server-side allowlists/parsing plus deterministic offline fallbacks | AI output must remain advisory; humans authorize emergency broadcasts and evacuation actions |
| Data retained too long | Explicit ticket expiry and authenticated scheduled cleanup | Alert on maintenance failure and validate backups have a matching retention/deletion policy |

## Security release criteria

- Zero known high/critical production dependency vulnerabilities.
- Cross-origin, unauthenticated, wrong-role, replay, and contention cases tested.
- Production configuration validator passes.
- Database backup restore has been exercised in the target environment.
- No bootstrap credential remains after initial ops-lead provisioning.
- Central logs and alerts do not contain raw session, invitation, management tokens, full phone numbers, or provider secrets.

Review this model after any new role, integration, personal-data field, authentication method, or infrastructure boundary.
