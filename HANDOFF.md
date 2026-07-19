# StadiumSense AI — Context Handoff

Last updated: 2026-07-17. This file exists so a new session (human or AI) can pick up this project without re-deriving everything from chat history. Update it whenever a work session materially changes architecture, data sources, or known issues — don't let it go stale like the last one did (it was deleted when the pre-migration `stadiumsense.html` prototype was retired; this is its replacement).

## What this is

A Next.js (App Router) rebuild of a GenAI-enabled smart-stadium fan/ops app for the FIFA World Cup 2026, themed "Meridian Worldcup 2026." The original hand-written single-file prototype (`stadiumsense.html`, one Claude call, fully simulated data) has been fully superseded. The current app is live-data-driven end to end: real football scores/standings/fixtures, real stadium geo/capacity data, real FIFA World Cup 2026 host venues, and a real interactive map — with a 3-provider AI fallback chain instead of a single hardcoded model call.

**Nothing in this repo has been committed yet.** Nearly everything described below exists only in the working tree (`git status --short` shows renames, modifications, and untracked new files across the whole live-data layer). Check with the user before assuming any of this is safe to discard.

## Tech stack

Next.js 16 (App Router, Turbopack) + React 19 + TypeScript + Tailwind v4 + Zustand (multi-slice store). Business logic (`lib/logic.js`, occupancy/routing/triage pure functions) carried over verbatim from the original prototype and still covered by `lib/logic.test.js` (`node:assert/strict`, no framework).

## Live data sources (all server-side proxies under `app/api/*`, keys in `.env.local` only)

| Source | Purpose | Client helper | Route | Notes |
|---|---|---|---|---|
| football-data.org | Live scores, standings, fixtures | `lib/footballData.ts` | `app/api/football/{scores,standings,fixtures}/route.ts` | Free tier scoped to a handful of competitions (PL/BSA/CL/ELC/EC). `getLiveScores()` cascades live → upcoming → finished; `getStandings()` falls back to prior season if current season is all-zero. |
| sportmonks.com | Secondary fixtures | `lib/footballData.ts` (`getSecondaryFixtures`) | `app/api/football/fixtures/route.ts` | Free tier limited to Danish Superliga (`league_id 271`). |
| Zyla API Hub — World Soccer Stadiums API | Real stadium geo/capacity lookup by name | `lib/stadiumGeo.ts` (`getStadiumInfo`) | consumed inside `footballData.ts`'s `attachVenues()` | **Quirky response shape**: the API returns an array whose first element is a JSON-*encoded string*, not a parsed object — `parseZylaResponse()` double-parses defensively. Indefinite in-process cache. Returns `null` (never fabricated data) for teams outside its coverage — `lib/stadiumNames.ts` is the only static table left (team → stadium *name* string, no coordinates, used purely to know what to ask Zyla for). |
| Apify actor task `benign_hindrance~fifa-wc-2026-venue-stadium-scraper-task` | Real FIFA World Cup 2026 host venue list (stadium, city, country, roof type, matches assigned) | `lib/apifyVenues.ts` (`getWorldCupVenues`) | `app/api/venues/route.ts` | Uses `run-sync-get-dataset-items` (runs the actor synchronously). Genuinely slow (tens of seconds on a cache miss) — 90s `AbortController` timeout, 24h cache. Rendered in `components/stadiums/StadiumsSection.tsx` as a "Real FIFA World Cup 2026 host venues" block below the fictional 4-gate grid. |
| NVIDIA NIM → Gemini → Anthropic Claude | AI fallback chain for all 8 AI features (fan chat, triage, briefing, translation, evac draft, etc.) | `lib/aiProvider.ts` (`callAi`) | all `app/api/{advisory-broadcast,evac-draft,fan-chat,incident-triage,route-finder,shift-briefing,sop-chat,translate-page}/route.ts` | Tries NVIDIA (`meta/llama-3.1-8b-instruct`) first, then Gemini REST (`gemini-2.5-flash-lite`), then Claude SDK (`claude-sonnet-4-6`); each provider has its own timeout, failures are caught and logged, only the last error propagates if all three fail. Replaces the old single-provider `lib/claude.ts` (deleted). |

Required `.env.local` keys (see `.env.local.example` for the current template): `NVIDIA_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `FOOTBALL_DATA_API_KEY`, `SPORTMONKS_API_KEY`, `ZYLA_API_KEY`, `APIFY_API_TOKEN`. All are server-only, gitignored via `.env*`, never referenced in tracked source.

`hooks/useLiveFootballData.ts` mounts once (in `AppShell`) and polls each feed on its own interval matched to its server-side cache TTL: scores 60s, standings/fixtures 5min, venues 30min.

## The live map

`components/live-pulse/StadiumMap.tsx` — Leaflet + react-leaflet v5, loaded via `next/dynamic({ ssr:false })` (Leaflet touches `window`/`document` at import time, which crashes Next's static prerendering otherwise). Ported from the CrowdCompass reference repo's navigation/tracking concepts, adapted onto this app's existing fictional venue graph:

- Recenters (flyTo) on whichever real-world stadium the live/next match's venue resolves to (`focusMatch.venue`), falling back to a hardcoded stadium if no venue data is available yet.
- `lib/venueLayout.ts` projects the existing fictional venue graph's 0–100 normalized x/y grid (`ROUTE_NODES` in `lib/logic.js`) onto real lat/lng offsets around whatever the current stadium's real center is (meters-to-degrees projection math) — so the *shape* of the fictional venue is preserved but placed at a real location.
- Renders zone/gate markers colored by live occupancy, the fan's "you are here" marker, and the active computed route (shared via `lib/store/mapSlice.ts` with `components/fan-companion/RouteFinderPanel.tsx`, so the route finder panel and the map show the same path).
- `RecenterOnStadium`/`FlyToZone` both guard on `Number.isFinite` before calling `flyTo` — Leaflet throws `Invalid LatLng object: (NaN, NaN)` if the map container is still 0×0 during initial layout, which surfaced during dev and needed `map.invalidateSize()` called first too.

Store composition (`lib/store/index.ts`) is now 8 slices: `simulation`, `incidents`, `preferences`, `volunteer`, `tickets`, `liveFootball`, `map`, `venues`. `simulationSlice.ts` had its fake score-ticking removed (superseded by live data) but keeps occupancy/shuttle/cups simulation — there's no real API for this fictional venue's crowd ops.

## Image pipeline (fixed a real caching bug — read before touching images)

All images (`hero`, `players`, `teams` — 15 files) live under `app/_assets/*` and are referenced via **static ES imports** (`import heroImg from "@/app/_assets/hero/ronaldo.png"`), not `public/`-relative string paths. This was a deliberate fix: with string paths, replacing a file at the same path could still serve a stale cached copy (browser or dev-server cache) because the URL never changed. With static imports, Next.js content-hash-fingerprints each file at build time (e.g. `ronaldo.2izvc37pqf77-.png`) and auto-infers width/height, so hardcoded `width`/`height` props were dropped.

**To swap an image going forward:** just overwrite the file at its existing path under `app/_assets/...` — any new file, any dimensions. The import gets a new hash automatically; there is no cache-busting step, no code change, no restart needed.

Files touched: `components/hero/HeroSection.tsx`, `components/players/PlayersSection.tsx` (6 imports), `components/teams/TeamsSection.tsx` (8 imports). `next.config.ts` also has `images.remotePatterns` for `crests.football-data.org` and `cdn.sportmonks.com` (remote crest images used in Scoreboard/Groups).

There is also an **untracked, unrelated `assets/` directory at repo root** (`assets/banners`, `assets/hero`, `assets/players`, `assets/withBG` — raw source images/videos, some with spaces in filenames). This looks like the user's original raw asset dump, not something the app reads from. Don't delete it without asking — it's not part of the build but hasn't been confirmed disposable.

## Known gotchas (hit during this migration, will likely recur)

- **Turbopack dev-server cache staleness** — edited CSS/JS sometimes doesn't propagate to the running dev server despite HMR reporting success. Fix: stop the server, `rm -rf .next`, restart. Confirm the fix actually took by grepping the rebuilt `.next` output directly — don't just trust the browser.
- **Browser-tool console log accumulation** — `read_console_messages` on a long-lived tab accumulates history across the whole session and never clears on navigation, which can make a long-fixed error look like it's still happening. Open a fresh tab (`tabs_create`) for an authoritative "is this happening right now" check.
- **`computer` (screenshot/zoom) tool has repeatedly timed out** in this app, independent of code changes — likely the WebGL hero scene. Prefer `get_page_text`, `javascript_tool`, `read_network_requests` for verification when screenshots hang.
- **Zyla's response is an array containing a JSON-encoded string**, not parsed JSON — always double-parse defensively (see `parseZylaResponse` in `lib/stadiumGeo.ts`).
- **Apify's `runs/last/dataset/items` 404s if no prior run exists** — use `run-sync-get-dataset-items` to trigger a fresh synchronous run instead.

## Outstanding / not yet done

1. **Nothing has been committed.** The user has been asked after each round of work whether to commit and hasn't said yes yet — confirm before assuming any of this should be squashed, amended, or discarded.
2. **Orphaned `.claude/worktrees/nextjs-migration` directory** can't be fully deleted — stray locked `node.exe` processes (leftover `next dev`/`next start` from an earlier session) hold native `.node` DLLs open, and killing processes is outside auto-mode's allowed actions. It's gitignored (`.gitignore` has `/.claude/worktrees/`) so it doesn't affect the repo, but it's still on disk. User needs to manually close those processes if they want it gone.
3. No automated tests were added for any of the new live-data/AI-fallback/map code — only `npx tsc --noEmit`, `npm run lint`, and `npm run build` were run, plus manual verification in-browser. `lib/logic.test.js`'s 92 tests still cover only the original pure-function logic, unchanged.
4. In-memory caches (`Map`-based, per `cached()` helper) in `footballData.ts`/`stadiumGeo.ts`/`apifyVenues.ts` don't survive multi-instance scaling or restarts — fine for a single dev/demo instance, would need a shared store (Redis etc.) for real deployment, same caveat the original README already called out for the rate limiter.

## If someone else continues this

- Follow the existing per-source-file pattern: a `lib/*.ts` server-only fetch+cache helper, a thin `app/api/*/route.ts` GET wrapper, a store slice if the UI needs to react to it, and a poll interval in `hooks/useLiveFootballData.ts` matched to that route's cache TTL.
- Keep the "never fabricate data" rule the rest of this migration followed: every live-data helper returns `null`/empty on a genuine miss (wrong competition scope, team not in Zyla's coverage, etc.) rather than falling back to made-up numbers. Only `lib/logic.js`'s fictional-venue simulation (occupancy, shuttles, cups) is intentionally synthetic, because there's no real sensor feed to replace it with yet.
- Adding a 4th AI provider or reordering the fallback chain: edit the `PROVIDERS` array in `lib/aiProvider.ts` — each entry is just an async function with its own timeout; order is priority order.
- If images look stale after a swap: confirm the reference is a static import (`@/app/_assets/...`) not a `public/`-relative string — a straggler using the old pattern is the likely cause, not a cache bug.
