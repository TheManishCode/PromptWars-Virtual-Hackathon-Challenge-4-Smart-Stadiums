/* ============================================================
   Venue identity + enrichment — PURE logic (no I/O, no server
   imports) so it stays unit-testable in Node (lib/venueMatch.test.ts).

   The runtime rule (see lib/server/venues.ts):
     fixture -> find stored venue by canonical identity
       hit  -> serve from DB, 0 external calls
       miss -> query OSM + Zyla + Wikidata ONCE, merge, store
               permanently; every later occurrence is DB-only.

   This module owns: name normalization, the multi-source merge
   (field-by-field, best-source-wins), provenance, and focus-fixture
   selection. The DB/HTTP live in lib/server/*.
   ============================================================ */

/* ---------------- shapes ---------------- */

export interface FixtureVenueInput {
  fixtureId: string;
  competitionCode: string;
  kickoffAt: string;
  venueName: string | null;
  venueId?: string | null; // provider (e.g. FIFA) venue id when available
  city?: string | null;
  countryCode?: string | null;
  latitude?: number | null; // some feeds attach coordinates
  longitude?: number | null;
}

export interface OsmVenue {
  osmType: string; // "way" | "relation" | "node"
  osmId: number;
  name: string | null;
  officialName: string | null;
  latitude: number | null;
  longitude: number | null;
  capacity: number | null;
  openingYear: number | null;
  surface: string | null;
  address: string | null;
  boundaryGeojson: unknown | null;
  gates: VenueGate[];
  wikidataId: string | null; // OSM `wikidata=` tag — the enrichment chain
}

export interface ZylaVenue {
  name: string | null;
  city: string | null;
  country: string | null;
  capacity: number | null;
  latitude: number | null;
  longitude: number | null;
}

export interface WikidataVenue {
  qid: string;
  name: string | null;
  capacity: number | null;
  latitude: number | null;
  longitude: number | null;
  openingYear: number | null;
  surface: string | null;
  imageUrl: string | null;
}

export interface VenueGate {
  ref: string | null; // e.g. "Gate A"
  latitude: number;
  longitude: number;
}

export type EnrichmentStatus = "pending" | "partial" | "complete";

export interface FieldProvenance {
  value: string | number | null;
  source: string; // "openstreetmap" | "zyla" | "wikidata" | "fixture" | "seed"
  confidence: number; // 0..1
}

export interface EnrichedVenue {
  canonicalName: string;
  fifaDisplayName: string | null;
  normalizedName: string;
  city: string | null;
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
  capacity: number | null;
  openingYear: number | null;
  surface: string | null;
  address: string | null;
  imageUrl: string | null;
  boundaryGeojson: unknown | null;
  gates: VenueGate[];
  aliases: string[];
  externalIds: Array<{ provider: string; externalId: string }>;
  enrichmentStatus: EnrichmentStatus;
  provenance: Record<string, FieldProvenance>;
}

/* ---------------- name normalization ---------------- */

/* Lowercase, strip diacritics, drop the generic "stadium" word in a few
   languages, collapse punctuation. Deliberately NOT sufficient on its own —
   stripping "stadium" can collide (many "City Stadium"s), so every caller
   combines this with city + countryCode (and, post-enrichment, coordinate
   proximity). See findStoredVenue()'s lookup order. */
export function normalizeVenueName(value: string): string {
  return (value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\b(stadium|stadion|estadio|stade|arena)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/* Validate geographic coordinates are within valid bounds. */
export function isValidCoordinate(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return typeof lat === "number" && typeof lng === "number" &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/* Validate capacity is a reasonable stadium size. */
export function isValidCapacity(cap: number | null | undefined): boolean {
  return typeof cap === "number" && Number.isFinite(cap) && cap > 0 && cap <= 200000;
}

export function uniqueStrings(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const t = (v ?? "").trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

/* Haversine distance in metres — used for the coordinate-proximity match
   (last resort) and to sanity-check that OSM/Zyla/Wikidata agree on where
   the stadium is before trusting a merge. */
export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/* ---------------- merge ---------------- */

/* Per-field source confidence — derived from what each source is
   authoritative for (see the field-by-field table in the design), not magic
   numbers pulled per value. */
const CONF = {
  osmGeometry: 0.98,
  osmTag: 0.8,
  sportmonks: 0.92,
  zyla: 0.85,
  wikidata: 0.9,
  fixture: 0.6,
  seed: 0.95,
} as const;

/* Select the highest-confidence non-empty value. Candidates are sorted by
   confidence descending so the best source always wins regardless of the
   caller's array order — fixing the original first-truthy bug. */
function pick<T>(
  candidates: Array<{ value: T | null | undefined; source: string; confidence: number }>,
): FieldProvenance | null {
  const sorted = [...candidates].sort((a, b) => b.confidence - a.confidence);
  for (const c of sorted) {
    if (c.value !== null && c.value !== undefined && c.value !== "") {
      return { value: c.value as string | number, source: c.source, confidence: c.confidence };
    }
  }
  return null;
}

function mergeAddress(...parts: Array<string | null | undefined>): string | null {
  const cleaned = parts
    .map((p) => (p ?? "").trim())
    .filter((p) => p.length > 1 && p !== ","); // reject empty and lone-comma artifacts
  const longest = cleaned.sort((a, b) => b.length - a.length)[0];
  return longest || null;
}

export interface MergeInput {
  fixture: FixtureVenueInput;
  osm: OsmVenue | null;
  zyla: ZylaVenue | null;
  wikidata: WikidataVenue | null;
  /** Optional trusted reference row (e.g. seeded WC-2026 host venue). */
  seed?: Partial<EnrichedVenue> | null;
}

export function mergeVenueSources(input: MergeInput): EnrichedVenue {
  const { fixture, osm, zyla, wikidata, seed } = input;
  const provenance: Record<string, FieldProvenance> = {};
  const record = (field: string, p: FieldProvenance | null) => {
    if (p) provenance[field] = p;
  };

  const canonical = pick<string>([
    { value: seed?.canonicalName, source: "seed", confidence: CONF.seed },
    { value: osm?.officialName, source: "openstreetmap", confidence: CONF.osmTag },
    { value: osm?.name, source: "openstreetmap", confidence: CONF.osmGeometry },
    { value: zyla?.name, source: "zyla", confidence: CONF.zyla },
    { value: wikidata?.name, source: "wikidata", confidence: CONF.wikidata },
    { value: fixture.venueName, source: "fixture", confidence: CONF.fixture },
  ]);
  const canonicalName = (canonical?.value as string) ?? "Unknown venue";
  record("canonicalName", canonical);

  const latP = pick<number>([
    { value: seed?.latitude, source: "seed", confidence: CONF.seed },
    { value: osm?.latitude, source: "openstreetmap", confidence: CONF.osmGeometry },
    { value: zyla?.latitude, source: "zyla", confidence: CONF.zyla },
    { value: wikidata?.latitude, source: "wikidata", confidence: CONF.wikidata },
    { value: fixture.latitude, source: "fixture", confidence: CONF.fixture },
  ]);
  const lngP = pick<number>([
    { value: seed?.longitude, source: "seed", confidence: CONF.seed },
    { value: osm?.longitude, source: "openstreetmap", confidence: CONF.osmGeometry },
    { value: zyla?.longitude, source: "zyla", confidence: CONF.zyla },
    { value: wikidata?.longitude, source: "wikidata", confidence: CONF.wikidata },
    { value: fixture.longitude, source: "fixture", confidence: CONF.fixture },
  ]);
  record("latitude", latP);
  record("longitude", lngP);

  const capP = pick<number>([
    { value: seed?.capacity, source: "seed", confidence: CONF.seed },
    { value: zyla?.capacity, source: "zyla", confidence: CONF.zyla },
    { value: wikidata?.capacity, source: "wikidata", confidence: CONF.wikidata },
    { value: osm?.capacity, source: "openstreetmap", confidence: CONF.osmTag },
  ]);
  record("capacity", capP);

  const openP = pick<number>([
    { value: seed?.openingYear, source: "seed", confidence: CONF.seed },
    { value: wikidata?.openingYear, source: "wikidata", confidence: CONF.wikidata },
    { value: osm?.openingYear, source: "openstreetmap", confidence: CONF.osmTag },
  ]);
  record("openingYear", openP);

  const surfaceP = pick<string>([
    { value: wikidata?.surface, source: "wikidata", confidence: CONF.wikidata },
    { value: osm?.surface, source: "openstreetmap", confidence: CONF.osmTag },
  ]);
  record("surface", surfaceP);

  const cityP = pick<string>([
    { value: seed?.city, source: "seed", confidence: CONF.seed },
    { value: zyla?.city, source: "zyla", confidence: CONF.zyla },
    { value: fixture.city, source: "fixture", confidence: CONF.fixture },
  ]);
  record("city", cityP);

  // Note: zyla.country is a full country NAME (e.g. "France"), not an ISO
  // code — do NOT merge it into countryCode. Only accept actual ISO codes.
  const countryP = pick<string>([
    { value: seed?.countryCode, source: "seed", confidence: CONF.seed },
    { value: fixture.countryCode, source: "fixture", confidence: CONF.fixture },
  ]);
  record("countryCode", countryP);

  const imageP = pick<string>([
    { value: seed?.imageUrl, source: "seed", confidence: CONF.seed },
    { value: wikidata?.imageUrl, source: "wikidata", confidence: CONF.wikidata },
  ]);
  record("imageUrl", imageP);

  // Build Zyla address only if at least one part is non-empty
  const zylaAddr = zyla ? [zyla.city, zyla.country].filter(Boolean).join(", ") || null : null;
  const address = mergeAddress(seed?.address, osm?.address, zylaAddr);
  const boundaryGeojson = osm?.boundaryGeojson ?? seed?.boundaryGeojson ?? null;
  const gates = osm?.gates?.length ? osm.gates : (seed?.gates ?? []);

  const aliases = uniqueStrings([
    fixture.venueName,
    seed?.canonicalName,
    osm?.name,
    osm?.officialName,
    zyla?.name,
    wikidata?.name,
    canonicalName,
    ...(seed?.aliases ?? []),
  ]);

  const externalIds: Array<{ provider: string; externalId: string }> = [];
  if (fixture.venueId) externalIds.push({ provider: "fifa", externalId: fixture.venueId });
  if (osm) externalIds.push({ provider: "osm", externalId: `${osm.osmType}/${osm.osmId}` });
  if (wikidata) externalIds.push({ provider: "wikidata", externalId: wikidata.qid });
  for (const e of seed?.externalIds ?? []) externalIds.push(e);

  // Validate coordinates and capacity before accepting them
  const rawLat = (latP?.value as number) ?? null;
  const rawLng = (lngP?.value as number) ?? null;
  const latitude = isValidCoordinate(rawLat, rawLng) ? rawLat : null;
  const longitude = isValidCoordinate(rawLat, rawLng) ? rawLng : null;
  const rawCap = (capP?.value as number) ?? null;
  const capacity = isValidCapacity(rawCap) ? rawCap : null;

  // "complete" needs identity + where + how-big; "partial" if a source failed
  // or those are missing; "pending" only if we learned essentially nothing.
  const anySource = !!(osm || zyla || wikidata || seed);
  const enrichmentStatus: EnrichmentStatus =
    latitude !== null && longitude !== null && capacity !== null && canonicalName !== "Unknown venue"
      ? "complete"
      : anySource
        ? "partial"
        : "pending";

  // Filter "Unknown venue" out of aliases — it's a fallback label, not an identity
  const cleanAliases = aliases.filter((a) => a !== "Unknown venue");

  return {
    canonicalName,
    fifaDisplayName: fixture.venueName ?? seed?.fifaDisplayName ?? null,
    normalizedName: normalizeVenueName(canonicalName),
    city: (cityP?.value as string) ?? null,
    countryCode: (countryP?.value as string) ?? null,
    latitude,
    longitude,
    capacity,
    openingYear: (openP?.value as number) ?? null,
    surface: (surfaceP?.value as string) ?? null,
    address,
    imageUrl: (imageP?.value as string) ?? null,
    boundaryGeojson,
    gates,
    aliases: cleanAliases,
    externalIds: uniqueExternalIds(externalIds),
    enrichmentStatus,
    provenance,
  };
}

function uniqueExternalIds(ids: Array<{ provider: string; externalId: string }>) {
  const seen = new Set<string>();
  const out: typeof ids = [];
  for (const id of ids) {
    const key = `${id.provider}:${id.externalId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(id);
  }
  return out;
}

/* ---------------- focus fixture selection ---------------- */

export interface FocusFixture {
  id: string | number;
  status: string; // SCHEDULED | TIMED | LIVE | IN_PLAY | PAUSED | FINISHED | ...
  kickoffAt: string; // ISO
  stage?: string | null;
  venueName?: string | null;
}

const LIVE_STATUSES = new Set(["LIVE", "IN_PLAY", "PAUSED"]);
const FINISHED_STATUSES = new Set(["FINISHED", "AWARDED"]);

const STAGE_WEIGHTS: Record<string, number> = {
  FINAL: 100,
  THIRD_PLACE: 90,
  SEMI_FINALS: 80,
  SEMI_FINAL: 80,
  QUARTER_FINALS: 70,
  QUARTER_FINAL: 70,
  LAST_16: 60,
  ROUND_OF_16: 60,
  ROUND_OF_32: 50,
  GROUP_STAGE: 40,
  REGULAR_SEASON: 40,
};

export function importanceScore(fixture: FocusFixture): number {
  const stage = (fixture.stage ?? "").toUpperCase();
  return STAGE_WEIGHTS[stage] ?? 40;
}

/* Focus = the match a fan on-site cares about right now:
   live (highest-stakes first) > next upcoming > most-recent finished within
   a grace window. Returns null when there's nothing today. */
export function selectFocusedFixture(
  fixtures: FocusFixture[],
  now: Date,
  recentWindowMs = 3 * 60 * 60 * 1000,
): FocusFixture | null {
  const live = fixtures
    .filter((f) => LIVE_STATUSES.has((f.status || "").toUpperCase()))
    .sort((a, b) => importanceScore(b) - importanceScore(a));
  if (live.length > 0) return live[0];

  const upcoming = fixtures
    .filter((f) => !FINISHED_STATUSES.has((f.status || "").toUpperCase()))
    .filter((f) => new Date(f.kickoffAt).getTime() > now.getTime())
    .sort((a, b) => new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime());
  if (upcoming.length > 0) return upcoming[0];

  const recentFinished = fixtures
    .filter((f) => FINISHED_STATUSES.has((f.status || "").toUpperCase()))
    .filter((f) => now.getTime() - new Date(f.kickoffAt).getTime() <= recentWindowMs)
    .sort((a, b) => new Date(b.kickoffAt).getTime() - new Date(a.kickoffAt).getTime());
  if (recentFinished.length > 0) return recentFinished[0];

  // No live/upcoming/recent — fall back to the most recent finished at all,
  // so the app always has *a* venue to show rather than nothing.
  return (
    fixtures
      .filter((f) => FINISHED_STATUSES.has((f.status || "").toUpperCase()))
      .sort((a, b) => new Date(b.kickoffAt).getTime() - new Date(a.kickoffAt).getTime())[0] ?? null
  );
}
