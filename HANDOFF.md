# StadiumSense Graft-3D-Backend — HANDOFF & CONTEXT LOG

This file maintains a git-like chronological history of changes, discoveries, and pending work for the `graft-3d-backend` worktree. 
**ALL AI AGENTS MUST UPDATE THIS FILE BEFORE ENDING THEIR SESSION.**

---

## What Needs to Be Built (Pending Work)

### 1. Database & Schema
- `004_venues.sql`: Remove two redundant indexes `venues_normalized_name_idx` and `venue_aliases_lookup_idx` (they are covered by composite constraints).
- Phase 3 Football Data Ingestion: Create migration for football tables (competitions, teams, fixtures, squads).

### 2. Backend Logic
- **Venue Concurrency**: Address the concurrency issue in `venues.ts` `refreshVenue` (it lacks an advisory lock).
- **Venue Missing ID Bug**: `refreshVenue` calls `persistVenue` which uses an `ON CONFLICT` clause. If `normalizedName` changed from an API response, the conflict clause misses, inserting a new row and abandoning the old ID. This orphans the venue's aliases.
- **OSM Rate Limiting**: Implement a global rate-limiter queue (e.g., using `p-limit`) for OSM outbound requests in `venueSources.ts` to prevent Nominatim 429 IP bans. Currently, it only waits 400ms on failure which is insufficient for global throughput.

### 3. Frontend Integration
- **Dynamic Content Replacement**: Hook up the frontend to the new dynamic API endpoints. Replace `NewsV2.tsx` and `HistoryV2.tsx` static data with dynamic fetching from `/api/news` and `/api/highlights`.
- Integrate the `/api/focus` route into the live stadium rendering system so the map automatically focuses on the current or upcoming live fixture.

---

## Chronological Change Log (History)

### [2026-07-19] Session 1: Audit and Dynamic Content Implementation (Current State)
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
