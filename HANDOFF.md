# StadiumSense Graft-3D-Backend — HANDOFF & CONTEXT LOG

This file maintains a git-like chronological history of changes, discoveries, and pending work for the `graft-3d-backend` worktree. 
**ALL AI AGENTS MUST UPDATE THIS FILE BEFORE ENDING THEIR SESSION.**

---

## What Needs to Be Built (Pending Work)

### 1. Database & Schema
- Phase 3 Football Data Ingestion: Create migration for football tables (competitions, teams, fixtures, squads) to store fixture data in PostgreSQL instead of in-memory caches.

### 2. Backend Logic
- **SportMonks Venue Merge**: Wire the new `lib/server/sportmonksVenues.ts` client into the enrichment chain in `venues.ts` → `enrichFromSources()`. Currently the client exists but is not called during enrichment. Add SportMonks as a source alongside OSM + Zyla + Wikidata in `Promise.allSettled`.
- **Wikidata Rate Limit**: Consider adding the same `osmThrottle` wrapper to Wikidata calls if volume grows (Wikidata is currently chained after OSM so it's naturally serialized, but a direct Wikidata search path would need throttling).
- **Empty Venue Name Guard**: If `input.venueName` is empty and there's no `venueId`, `resolveVenue` acquires a lock, double-checks, still finds nothing, and calls `enrichFromSources` — which can't do much without a name. Consider returning `null` early for nameless, ID-less inputs.

### 3. Frontend Integration
- **Focus Route Integration**: Wire the `/api/focus` endpoint into the 3D stadium rendering system and the live map so the camera/focus automatically tracks the current or upcoming live fixture venue.
- **Venue Detail Page**: Create `/api/venues/[id]` route for individual venue detail views.
- **Admin Venue Refresh**: Create `POST /api/admin/venues/[id]/refresh` route for ops-lead triggered venue re-enrichment.

### 4. Testing
- Add integration tests for the new `/api/news`, `/api/highlights`, and `/api/focus` routes.
- Add unit tests for `newsData.ts` and `highlightVideos.ts` provider fallback logic.

---

## Chronological Change Log (History)

### [2026-07-19] Session 2: Backend Fixes + Frontend Dynamic Content (Commit `0d1fe57`)
**Goal:** Fix all remaining backend bugs from the audit and replace hardcoded frontend content with dynamic API data.

**Backend Fixes:**
1. **`refreshVenue` Rewrite (`venues.ts`):**
   - Added advisory lock (`pg_advisory_xact_lock`) to prevent concurrent refresh requests from duplicating external API calls.
   - Changed from `ON CONFLICT` upsert to direct `UPDATE ... WHERE id = $id` to fix the orphan-ID bug where a changed `normalizedName` caused the conflict clause to miss and insert a new row.
   - Moved `enrichFromSources()` call OUTSIDE the transaction to avoid holding a DB connection open during slow external I/O.
2. **OSM Global Rate Limiter (`venueSources.ts`):**
   - Implemented a promise-chain serializer (`osmThrottle`) that enforces ≤1 Nominatim request per second globally, preventing 429 IP bans under concurrent venue enrichment.
3. **Migration 005 (`005_venue_schema_cleanup.sql`):**
   - Removed redundant indexes `venues_normalized_name_idx` and `venue_aliases_lookup_idx` (covered by composite unique constraints).

**Frontend Integration:**
4. **Content Store Slice (`contentSlice.ts`):**
   - New Zustand slice holding `newsArticles[]` and `highlightVideos[]` with independent status tracking.
   - Wired into the unified store in `lib/store/index.ts`.
5. **Polling Hook (`useLiveFootballData.ts`):**
   - Added `loadNews()` and `loadHighlights()` to the existing polling hook, sharing the 5-minute cadence with fixtures.
6. **Dynamic NewsSection (`components/news/NewsSection.tsx`):**
   - Now consumes articles from Zustand store (populated by `/api/news`). Falls back to original static articles when API data is unavailable.
   - Shows source attribution, formatted dates, and read-time estimates for dynamic articles.
7. **Dynamic HistorySection (`components/history/HistorySection.tsx`):**
   - Now consumes highlight videos from Zustand store (populated by `/api/highlights`). Shows featured video thumbnail + grid of supporting thumbnails.
   - Falls back to original static text when no videos are available.

**Verification:** TypeScript clean (0 errors), all 75 unit + 92 logic tests pass, `npm run build` succeeds.

---

### [2026-07-19] Session 1: Audit and Dynamic Content Implementation (Commit `0fea587` → Session 1 base)
**Goal:** Finalize the canonical venue enrichment system and start migrating hardcoded UI data to dynamic API data.

**Key Achievements & Fixes:**
1. **Audited Infrastructure:** Mapped the 001-004 database migrations, auth patterns, external APIs (football-data, SportMonks, Zyla, OSM, Wikidata, Apify, AI providers), and Zustand store slices.
2. **Fixed 6 Critical Bugs in `venueMatch.ts`:**
   - Fixed `pick()` to sort by confidence correctly instead of taking the first truthy value (preventing lower-confidence data from overwriting better data).
   - Added robust bounds validation for coordinates (`isValidCoordinate`) and capacity (`isValidCapacity`).
   - Fixed empty Zyla address merging (prevented `", "` output).
   - Stopped merging non-ISO `zyla.country` into `countryCode`.
   - Stripped `"Unknown venue"` fallback string from being learned as an alias.
3. **Fixed Venue Source Bugs (`venueSources.ts`, `venues.ts`):**
   - Fixed `toNumber` returning `0` for empty strings.
   - Fixed `sql.json` null serialization to use SQL `NULL`, fixing a bug where `coalesce` in the upsert conflict clause was being overridden by literal JSON `"null"` strings.
4. **Tests Added:** Wrote comprehensive unit tests for `venueMatch.ts` (40 tests total). Verified that all 92 logic and 75 unit tests pass, and `npm run build` succeeds without TypeScript errors.
5. **New Features (Dynamic Content):**
   - Implemented `lib/newsData.ts` (GNews + The Guardian).
   - Implemented `lib/highlightVideos.ts` (YouTube Data API v3).
   - Implemented `lib/server/sportmonksVenues.ts` (SportMonks client with strict bounding validations).
   - Created API endpoints: `/api/news`, `/api/highlights`, and `/api/focus`.
   - Updated `.env.local.example` with the new provider keys and constants.

**Agent Note:** TypeScript is fully clean. All unit and logic tests pass. The backend is ready for the frontend integration of News/Highlights and the database-backed football fixture ingestion.
