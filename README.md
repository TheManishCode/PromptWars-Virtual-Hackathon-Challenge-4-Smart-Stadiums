# StadiumSense

A smart‑stadium operations platform for the FIFA World Cup 2026. One AI reasoning
layer serves two audiences over shared, live venue state:

- **Fans** get a multilingual companion — chat, an interactive stadium map with real
  indoor + outdoor walking routes, live match data, accessibility‑aware guidance, and
  crowd advisories in their own language.
- **Operations** get a command center — AI incident triage with cluster escalation,
  live occupancy, shift briefings, a volunteer task board, and one‑click multilingual
  crowd advisories.

The front end is a 3D, scroll‑driven experience (react‑three‑fiber). The back end is a
real PostgreSQL application: authentication, incidents, advisories, tasks, ticket
registrations, venue data, and media are all server‑owned and durable — the browser
never pretends to be the source of truth.

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS, self‑hosted fonts (`next/font`) |
| 3D / motion | three.js + react‑three‑fiber, Framer Motion, lenis |
| Map | MapLibre GL + OpenFreeMap tiles (no key) |
| Client state | Zustand (caches server responses for rendering only) |
| Database | PostgreSQL via `postgres.js` |
| AI | Provider chain (NVIDIA → Gemini → Claude), **server‑side only** |
| Container | Multi‑stage Docker on `node:22-alpine` |

## Key capabilities

- **Fan chat** — reasons over the venue knowledge base plus a live occupancy snapshot,
  answers in the fan's language and reading level, and reroutes around congested gates.
- **Stadium map & routing** — real pathfinding, not straight lines: indoor routing runs
  Dijkstra over a surveyed venue graph (`venue_nodes`/`venue_edges`) with wheelchair and
  least‑crowded modes; outdoor legs use a Valhalla pedestrian router. Falls back to an
  explicit "unavailable" state rather than inventing a path.
- **Incident triage** — classifies messy free‑text reports into severity/category/action,
  persists atomically, and escalates when it detects a cluster (2+ incidents in one zone
  within 10 minutes). Keyword rules are the fallback, not the primary path.
- **Shift briefing & advisories** — synthesizes the persisted incident feed into a
  handover; advisories are drafted, reviewed, then broadcast to fans in seven languages.
- **Live data** — match scores/standings (football‑data.org), fixtures (Sportmonks),
  news (GNews/Guardian), highlights (YouTube), and venue enrichment from OpenStreetMap /
  Wikidata / Zyla, cached in Postgres and enriched once per venue.
- **DB‑managed media** — images are swappable by editing a `media_assets` row; the URL is
  cache‑busted by the row's `updated_at`, so replacing a link never serves a stale image.
- **Full i18n + accessibility** — whole‑page translation, a plain‑language mode, high
  contrast, keyboard navigation, `aria-live` regions, and `prefers-reduced-motion` support.

## Security model (important)

- **Verification is organizer‑issued, single‑use invitations** — no government IDs,
  selfies, or biometrics are ever collected. Redeeming an invitation sets an HttpOnly,
  SameSite=Strict session cookie; JavaScript never reads or stores the credential.
- **Roles** — `volunteer`, `supervisor`, `ops_lead`. Staff APIs require a staff session;
  advisory publishing requires an ops lead.
- **All secrets are server‑side only** — AI keys, `OPS_ACCESS_KEY`, `MAINTENANCE_SECRET`,
  `OCCUPANCY_INGEST_SECRET`, and routing keys never reach the browser.
- Every route re‑validates input with zod + allowlists, rate‑limits per IP, and renders
  all user/model text as React text (no `dangerouslySetInnerHTML`).

## Project structure

```
app/            Next.js routes — pages + app/api/* (REST endpoints)
components/     React UI (3D shell, sections, nav, map, panels)
hooks/          Client data hooks
lib/            Shared logic; lib/server/* is server-only (db, auth, venues, navigation)
db/migrations/  Numbered, idempotent SQL migrations
scripts/        migrate.mjs, config check, e2e verify
assets/         Source images served at runtime by /api/media/[assetKey]
public/         Static public assets
```

---

## Running locally

```bash
npm install
cp .env.local.example .env.local     # fill in the keys you have
npm run dev                          # http://localhost:3000
```

The app degrades gracefully: without AI keys, AI features fall back to deterministic
logic; without a database, persistent features return a clear 503 instead of faking
durability.

### With a database (full functionality)

```bash
# 1. Provision PostgreSQL and set DATABASE_URL in .env.local
#    (DATABASE_SSL=disable only for a trusted local DB)
# 2. Apply schema
npm run db:migrate
```

### Bootstrap the first operator

`OPS_ACCESS_KEY` exists only to mint the first ops‑lead invitation via
`POST /api/ops/invitations`. It is not accepted by normal staff APIs and must never be
placed in client code. After the first ops lead exists, all further invitations are
issued through the authenticated staff flow.

## Configuration

Copy `.env.local.example` — it documents every variable. The essentials:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection (required for persistence) |
| `NVIDIA_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | AI provider chain (any subset) |
| `OPS_ACCESS_KEY` | One‑time bootstrap for the first ops‑lead invitation |
| `PUBLIC_APP_ORIGIN` | Canonical origin; browser mutations from other origins are rejected |
| `RATE_LIMIT_IP_SALT` | Random salt for rate‑limit identity |
| `OCCUPANCY_INGEST_SECRET` | Header secret for the trusted telemetry gateway (`POST /api/occupancy`) |
| `MAINTENANCE_SECRET` | Header secret for the scheduled cleanup job |

Live‑data and enrichment keys (football, news, highlights, Zyla, OpenRouteService) are all
optional — missing ones simply disable that source. See the example file for the full list
and tuning knobs.

## Production / hosting

```bash
docker build -t stadiumsense .
docker run -p 3000:3000 --env-file .env.local stadiumsense
```

The image copies `assets/`, `db/`, and `scripts/` into the runtime so image serving and
`npm run db:migrate` work inside the container. Operator responsibilities in production:

1. Run `npm run db:migrate` once per database environment.
2. Point real crowd telemetry at `POST /api/occupancy` using `OCCUPANCY_INGEST_SECRET`;
   a 503 from occupancy means the UI shows an explicit "stale/unavailable" state.
3. Schedule `POST /api/ops/maintenance` (with `MAINTENANCE_SECRET`) to purge expired
   sessions, invitations, ticket registrations, and rate‑limit rows.
4. Because the rate limiter and some caches are in‑memory, use a shared store (e.g. Redis)
   if you scale beyond one instance.

## Quality gates

```bash
npm test          # logic tests + typed unit tests
npm run lint      # eslint
npx tsc --noEmit  # type check
npm run build     # production build
```

## Honest limitations

- Occupancy is authoritative only when a real telemetry gateway feeds `/api/occupancy`;
  without it, the display shows an unavailable state rather than simulated numbers.
- Indoor routing needs a surveyed `venue_nodes`/`venue_edges` graph per venue; venues
  without one return "indoor data not published" instead of a guessed route.
- The in‑memory rate limiter and route caches do not survive multi‑instance scaling.
