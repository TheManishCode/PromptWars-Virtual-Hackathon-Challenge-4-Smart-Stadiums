# StadiumSense frontend integration context

This file is the contract for the ongoing frontend rebuild. The backend and database described below already exist. Do not recreate volunteer verification, tasks, ticket records, incidents, advisories, authentication, or authorization in Zustand/localStorage. Client state may cache server responses for rendering, but the server is the source of truth.

## Non-negotiable identity design

- Do not collect or upload government IDs, selfies, biometric data, or identity-document filenames.
- Volunteers and staff are verified through organizer-issued, single-use roster invitations.
- A typed volunteer ID is an identifier, never proof of identity.
- Successful invitation redemption sets an HttpOnly, SameSite=Strict session cookie. Frontend JavaScript must not read or persist the credential.
- Remove the old 3.5-second auto-approval and `markVolunteerVerified()` flow.
- Remove the ops-key input and `sessionStorage` use. Staff API access now accepts a supervisor/ops-lead session. `OPS_ACCESS_KEY` is only a server-side bootstrap/automation credential.
- Treat all 401 responses as signed-out/insufficient-role states and all 409 responses as stale/conflicting state that requires a refetch.

## Authentication APIs

### Redeem invitation

`POST /api/auth/redeem-invitation`

```json
{ "token": "token from invitation link" }
```

Success: `200 { "verified": true }` and an HttpOnly session cookie.

### Read/end session

- `GET /api/auth/session` -> `{ authenticated: true, account }`, or 401.
- `DELETE /api/auth/session` -> 204 and clears the cookie.

The account contains `id`, `email`, `displayName`, `role`, `volunteerId`, and `verificationStatus`.

Invitation links should route into the volunteer/staff section, extract the token, redeem it once, then remove the token from the visible URL with `history.replaceState`.

## Volunteer APIs

- `GET /api/volunteers/profile` -> `{ profile }` for a verified volunteer.
- `PATCH /api/volunteers/profile` body: `{ phone, languages: string[] }`.
- `GET /api/volunteers/tasks` -> `{ tasks }`.
- `POST /api/volunteers/tasks` body: `{ zoneId, title, description, languagesNeeded }`.
- `POST /api/volunteers/tasks/:id/claim` -> claimed task identity/version; 409 if another volunteer won the race.
- `POST /api/volunteers/tasks/:id/complete` -> completed identity/version; only the assignee can complete it.
- `POST /api/volunteers/ticket-lookup` body: `{ orderRef, phoneLast4 }`. Both values must match; do not restore name-based enumeration.

For the volunteer section, replace selectors/actions from `volunteerSlice.ts` and `ticketsSlice.ts` with fetches to these APIs. Refetch after writes and on 409. Modest polling while the task board is visible is acceptable until realtime transport is added.

## Fan ticket registration

`POST /api/ticket-registrations`

```json
{
  "name": "Fan name",
  "phone": "+1 ...",
  "seatDetails": "Section/row/seat",
  "orderRef": "official confirmation reference",
  "consent": true
}
```

Add an explicit consent checkbox explaining that the data is visible to verified volunteers for match-day assistance and is automatically eligible for deletion after the configured retention period. Do not claim the data was saved before the API returns 201.

The successful response also includes a one-time `managementToken`. Keep `{ id, managementToken }` only on that fan's device and provide a "Delete my registration" action using `DELETE /api/ticket-registrations/:id` with `{ managementToken }`. The server stores only the token hash.

## Operations APIs

- `GET /api/ops/volunteers` -> server roster. Do not use the demo roster in Zustand.
- `PATCH /api/ops/volunteers/:accountId` body: `{ status: "verified" | "suspended" | "revoked" }`. Suspension/revocation immediately deletes that volunteer's sessions.
- `GET /api/ops/incidents` -> persisted incident feed.
- `POST /api/ops/incidents` body: `{ zoneId, severity, category, summary, recommendedAction, rationale }`. Server-side cluster escalation is authoritative.
- `PATCH /api/ops/incidents/:id` body: `{ status: "acknowledged" | "resolved" }`.
- `GET /api/ops/advisories` -> active advisories; this endpoint is public so fan screens can consume it.
- `POST /api/ops/advisories` body: `{ zoneId, severity, translations }`.
- `DELETE /api/ops/advisories/:id` -> 204.

The existing AI routes still draft/translate content; they no longer constitute the write itself:

1. Call `POST /api/incident-triage`. It classifies and persists the incident atomically and returns `{ triage, incident }` with status 201. Do not send a second `POST /api/ops/incidents`, or the incident will be duplicated.
2. Call `/api/advisory-broadcast`, show a review/confirmation state, then persist through `POST /api/ops/advisories`.
3. Keep evacuation output visibly marked as a draft. Do not add a broadcast action without a separate audited approval backend.

## Current frontend build blockers observed on 2026-07-19

The following frontend files were already missing/deleted while `AppShell.tsx` still imports them. Complete the current redesign or reconcile the imports; do not blindly restore old UI if it conflicts with the active redesign:

- `components/scoreboard/Scoreboard.tsx`
- `components/stadiums/StadiumsSection.tsx`
- `components/live-pulse/LivePulseSection.tsx`
- `components/players/PlayersSection.tsx`
- `components/teams/TeamsSection.tsx`
- `components/groups/GroupsSection.tsx`
- `components/tickets/TicketsSection.tsx`
- `components/news/NewsSection.tsx`
- `components/history/HistorySection.tsx`
- `components/fan-companion/FanSection.tsx`
- `components/volunteer-hub/VolunteerSection.tsx`
- `components/ops-center/OpsSection.tsx`

Other confirmed frontend-only failures:

- `components/ui/CountUp.tsx`: the effect cleanup returns `JSAnimation`; cleanup must return `void`, and `formatRef.current` must not be assigned during render.
- `components/ui/Reveal.tsx`: dynamically calling `motion.create()` during render violates React static-component rules and currently loses intrinsic props in TypeScript.
- `components/ui/TiltCard.tsx`: the same dynamic-component issue, plus ref/intrinsic-prop typing.
- `components/hero/HeroScene.tsx`: React immutability lint rejects mutation of the memoized alpha array and the hook-returned camera inside callbacks. Put mutable frame data in refs and isolate the Three.js imperative boundary in a lint-compatible way.
- `components/layout/Ticker.tsx`: a `//` comment is being rendered as JSX text; put the comment inside braces.

Run these gates after frontend integration:

```text
npm test
npm run lint
npx tsc --noEmit
npm run build
npm run test:e2e
```

## Backend/runtime setup

- Configure `DATABASE_URL`; use `DATABASE_SSL=disable` only for a trusted local PostgreSQL instance.
- Run `npm run db:migrate` once per database environment.
- Configure `OPS_ACCESS_KEY` only to bootstrap the first ops-lead invitation; normal staff APIs do not accept it. Do not expose it in client code.
- Schedule `POST /api/ops/maintenance` with the separate `MAINTENANCE_SECRET` to remove expired sessions, invitations, ticket registrations, and rate-limit rows.
- Only an ops lead may publish or clear persisted advisories; supervisors may work with incidents and volunteers.
- The backend intentionally returns 503 for persistent features when the database is absent rather than pretending browser state is durable.
- The operator must complete every infrastructure and policy step in `BACKEND_OPERATOR_ACTIONS.md`.
# Backend contract update: staff-owned task creation

`POST /api/volunteers/tasks` now requires a `supervisor` or `ops_lead` session. Verified volunteers may read, claim, and complete tasks but must not be shown a create-assignment control. Staff can read the same task collection. Treat 401 as an authentication/role failure and 409 on claim/complete as a concurrent state transition.

# Backend contract update: authoritative occupancy

Use `GET /api/occupancy` as the display source for live zone occupancy. Do not treat browser-generated/simulated occupancy as authoritative. Existing fan-chat, route-finder, shift-briefing, and evacuation request bodies may still include the current `occupancy` field for compatibility, but the backend deliberately ignores it and uses its fresh PostgreSQL snapshot. A 503 means telemetry is missing or stale and the UI must show an explicit unavailable/stale state rather than inventing safe-looking values. `POST /api/occupancy` is for the trusted telemetry gateway only; its secret must never enter frontend code.

`POST /api/sop-chat` now requires an authenticated verified volunteer or staff session. Handle 401 by showing the verification/sign-in flow.

Fan-chat `context.advisories` and `context.openIncidents`, and shift-briefing `recentIncidents`, are retained in request validation only for temporary frontend compatibility. The backend ignores those client values: fan chat loads published advisories itself and never accepts internal incident details from the public client; shift briefing loads its persisted incident feed. Remove those obsolete fields when convenient.
