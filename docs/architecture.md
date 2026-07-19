# StadiumSense production architecture

## Scope and principles

The Next.js application is a stateless web/API process. PostgreSQL is the source of truth for identity, sessions, volunteer work, fan ticket registrations, operational records, audit events, and distributed rate limits. Browser storage is never an authority for verification or authorization.

```mermaid
flowchart LR
  B[Browser] -->|HTTPS + strict session cookie| W[Next.js web/API]
  O[Protected operator automation] -->|maintenance secret| W
  W -->|parameterized SQL + transactions| P[(PostgreSQL)]
  G[Trusted crowd telemetry gateway] -->|ingest secret + timestamped snapshot| W
  W -->|server-side credentials| A[AI and sports providers]
  C[CI] -->|migration + integration tests| T[(Ephemeral PostgreSQL)]
```

## Trust boundaries

- Browser input, cookies, proxy headers, and upstream provider output are untrusted.
- Browser occupancy is ignored for safety decisions. Routing, fan guidance, shift briefs, and evacuation drafts load a complete, fresh snapshot ingested by the trusted telemetry gateway.
- The API validates bodies with Zod, checks exact origins for mutations, applies server-side RBAC, and uses parameterized SQL.
- Only hashes of invitations, sessions, ticket-management tokens, and client IP identities are persisted.
- The bootstrap key creates invitations only. It cannot call staff APIs. Remove it after the first ops-lead account is established.
- A fan ticket registration is consented, expires within 30 days, and can be deleted with its one-time management credential.

## Identity and volunteer verification

Verification is roster-backed invitation redemption:

1. An authorized organizer creates a short-lived invitation for a known email and volunteer badge ID.
2. The system stores only the invitation-token hash.
3. Redeeming the token atomically creates/updates the account and verified volunteer profile, consumes the invitation, revokes old sessions, issues a new opaque session, and records an audit event.
4. Every protected request rechecks the server-side account and verification status.
5. Ops can suspend or revoke the account; expired sessions and registrations are removed by scheduled maintenance.

This requires durable server storage. A stateless signed badge alone would make revocation, duplicate prevention, auditability, task ownership, and incident investigation materially weaker.

## Authorization matrix

| Capability | Public | Volunteer | Supervisor | Ops lead | Automation |
|---|---:|---:|---:|---:|---:|
| Register/delete own ticket details | Yes, with consent/token | Yes | Yes | Yes | No |
| Look up exact ticket reference + phone suffix | No | Yes | No | No | No |
| Read/claim/complete volunteer task | No | Yes | Read only | Read only | No |
| Create volunteer task | No | No | Yes | Yes | No |
| Manage incidents | No | No | Yes | Yes | No |
| Publish/clear advisory | No | No | No | Yes | No |
| Invite accounts | Bootstrap only | No | No | Yes | No |
| Run data-retention cleanup | No | No | No | Yes | Maintenance secret |

## Data and consistency

- Mutations and their audit records share a transaction.
- Task claims use a conditional update, so only one volunteer can win a race.
- Migration checksums make previously applied schema files immutable.
- Expiry indexes support maintenance without full-table scans.
- Application processes can scale horizontally because sessions, rate limits, and operational state are shared in PostgreSQL.
- Security incident triage and incident creation are one backend operation; deterministic classification remains available if every AI provider fails.

## Deployment contract

Run `npm run config:check`, `npm run db:migrate`, then deploy the immutable application image. Migrations are forward-only and must be backward-compatible with the currently running release. The readiness endpoint is `GET /api/health`; traffic must not be sent when it returns 503.

Current exception: the application build gate is red until the frontend-owned missing modules listed in `CLAUDE.md` are restored. Backend quality gates remain independently executable.
