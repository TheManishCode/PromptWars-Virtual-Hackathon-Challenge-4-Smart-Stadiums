import "server-only";
import { database } from "./db";
import { newRecordId } from "./auth";
import {
  mergeVenueSources,
  normalizeVenueName,
  type EnrichedVenue,
  type FixtureVenueInput,
} from "../venueMatch";
import { WC_2026_VENUES } from "../wcVenues";
import {
  lookupVenueFromOsm,
  lookupVenueFromWikidata,
  lookupVenueFromZyla,
} from "./venueSources";

/* Venue resolution — the runtime rule:
     fixture -> findStoredVenue (DB only, 0 external calls)
       hit  -> return it; auto-learn the fixture's display name as an alias
       miss -> advisory-lock the venue, enrich ONCE from OSM+Zyla+Wikidata,
               store permanently, return it.
   The (normalized_name, country) unique index + ON CONFLICT is the ultimate
   guarantee against duplicate rows; the advisory lock additionally prevents
   two concurrent misses from both hitting the external APIs. */

export interface StoredVenue {
  id: string;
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
  gates: unknown;
  enrichmentStatus: string;
  provenance: unknown;
  lastEnrichedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const VENUE_COLUMNS = `
  id, canonical_name as "canonicalName", fifa_display_name as "fifaDisplayName",
  normalized_name as "normalizedName", city, country_code as "countryCode",
  latitude, longitude, capacity, opening_year as "openingYear", surface, address,
  image_url as "imageUrl", boundary_geojson as "boundaryGeojson", gates,
  enrichment_status as "enrichmentStatus", provenance,
  last_enriched_at as "lastEnrichedAt", created_at as "createdAt", updated_at as "updatedAt"
`;

type Db = ReturnType<typeof database>;

/* ---------------- lookup (DB only) ---------------- */

export async function findStoredVenue(
  sql: Db,
  input: FixtureVenueInput,
): Promise<StoredVenue | null> {
  // 1. provider (FIFA) venue id — the strongest key when present
  if (input.venueId) {
    const byId = await sql<StoredVenue[]>`
      select ${sql.unsafe(VENUE_COLUMNS)} from venues v
      where v.id = (
        select venue_id from venue_external_ids
        where provider = 'fifa' and external_id = ${input.venueId} limit 1
      )
      limit 1`;
    if (byId[0]) return byId[0];
  }

  const normalized = normalizeVenueName(input.venueName ?? "");
  if (!normalized) return null;
  const country = input.countryCode ?? null;

  // 2. alias match (normalized), disambiguated by country when we have it
  const byAlias = await sql<StoredVenue[]>`
    select ${sql.unsafe(VENUE_COLUMNS)} from venues v
    join venue_aliases a on a.venue_id = v.id
    where a.normalized_alias = ${normalized}
      and (${country}::text is null or v.country_code is null or v.country_code = ${country})
    order by (v.country_code = ${country}) desc nulls last
    limit 1`;
  if (byAlias[0]) return byAlias[0];

  // 3. canonical normalized name + country
  const byName = await sql<StoredVenue[]>`
    select ${sql.unsafe(VENUE_COLUMNS)} from venues v
    where v.normalized_name = ${normalized}
      and coalesce(v.country_code, '') = coalesce(${country}::text, '')
    limit 1`;
  if (byName[0]) return byName[0];

  // 4. coordinate proximity (only if the fixture carried coordinates)
  if (typeof input.latitude === "number" && typeof input.longitude === "number") {
    const near = await sql<StoredVenue[]>`
      select ${sql.unsafe(VENUE_COLUMNS)} from venues v
      where v.latitude is not null and v.longitude is not null
        and abs(v.latitude - ${input.latitude}) < 0.01
        and abs(v.longitude - ${input.longitude}) < 0.01
      order by (abs(v.latitude - ${input.latitude}) + abs(v.longitude - ${input.longitude})) asc
      limit 1`;
    if (near[0]) return near[0];
  }

  return null;
}

/* ---------------- resolve (enrich-once-then-store) ---------------- */

export async function resolveVenue(input: FixtureVenueInput): Promise<StoredVenue> {
  const sql = database();

  const existing = await findStoredVenue(sql, input);
  if (existing) {
    await learnAlias(sql, existing.id, input.venueName, "fixture");
    return existing;
  }

  const normalized = normalizeVenueName(input.venueName ?? "");
  const lockKey = `${normalized}|${input.countryCode ?? ""}`;

  // Serialize concurrent resolution of THIS venue so only one request hits the
  // external APIs. The lock auto-releases at commit. ponytail: this holds a
  // connection during external I/O (once-per-venue, rare) — acceptable at this
  // volume; move enrichment outside the tx if enrichment throughput ever grows.
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${lockKey}))`;

    // double-check under the lock — another request may have just stored it
    const now = await findStoredVenue(tx as unknown as Db, input);
    if (now) {
      await learnAlias(tx as unknown as Db, now.id, input.venueName, "fixture");
      return now;
    }

    const enriched = await enrichFromSources(input);
    return persistVenue(tx as unknown as Db, enriched);
  });
}

async function enrichFromSources(input: FixtureVenueInput): Promise<EnrichedVenue> {
  const seed = wcSeedHint(input);
  // OSM + Zyla in parallel; Wikidata follows OSM's wikidata tag (precise chain).
  const [osmR, zylaR] = await Promise.allSettled([
    lookupVenueFromOsm(input),
    lookupVenueFromZyla(input),
  ]);
  const osm = osmR.status === "fulfilled" ? osmR.value : null;
  const zyla = zylaR.status === "fulfilled" ? zylaR.value : null;

  let wikidata = null;
  if (osm?.wikidataId) {
    const wdR = await Promise.allSettled([lookupVenueFromWikidata(osm.wikidataId)]);
    wikidata = wdR[0].status === "fulfilled" ? wdR[0].value : null;
  }

  return mergeVenueSources({ fixture: input, osm, zyla, wikidata, seed });
}

/* ---------------- persistence ---------------- */

async function persistVenue(sql: Db, v: EnrichedVenue): Promise<StoredVenue> {
  const id = newRecordId();
  // Use ternary to pass SQL NULL (not JSON literal "null") when JSONB fields
  // are absent — otherwise coalesce in the ON CONFLICT clause gets defeated
  // by a JSONB "null" value which IS non-null in SQL terms.
  const boundaryJson = v.boundaryGeojson != null ? sql.json(v.boundaryGeojson as unknown as null) : null;
  const gatesJson = v.gates.length > 0 ? sql.json(v.gates as unknown as null) : sql.json([]);
  const provenanceJson = sql.json(v.provenance as unknown as null);
  const rows = await sql<StoredVenue[]>`
    insert into venues (
      id, canonical_name, normalized_name, fifa_display_name, city, country_code,
      latitude, longitude, capacity, opening_year, surface, address, image_url,
      boundary_geojson, gates, enrichment_status, provenance, last_enriched_at,
      created_at, updated_at
    ) values (
      ${id}, ${v.canonicalName}, ${v.normalizedName}, ${v.fifaDisplayName},
      ${v.city}, ${v.countryCode}, ${v.latitude}, ${v.longitude}, ${v.capacity},
      ${v.openingYear}, ${v.surface}, ${v.address}, ${v.imageUrl},
      ${boundaryJson}, ${gatesJson}, ${v.enrichmentStatus},
      ${provenanceJson}, now(), now(), now()
    )
    on conflict (normalized_name, coalesce(country_code, '')) do update set
      canonical_name    = coalesce(excluded.canonical_name, venues.canonical_name),
      fifa_display_name = coalesce(excluded.fifa_display_name, venues.fifa_display_name),
      city              = coalesce(excluded.city, venues.city),
      country_code      = coalesce(excluded.country_code, venues.country_code),
      latitude          = coalesce(excluded.latitude, venues.latitude),
      longitude         = coalesce(excluded.longitude, venues.longitude),
      capacity          = coalesce(excluded.capacity, venues.capacity),
      opening_year      = coalesce(excluded.opening_year, venues.opening_year),
      surface           = coalesce(excluded.surface, venues.surface),
      address           = coalesce(excluded.address, venues.address),
      image_url         = coalesce(excluded.image_url, venues.image_url),
      boundary_geojson  = coalesce(excluded.boundary_geojson, venues.boundary_geojson),
      gates             = case when excluded.gates = '[]'::jsonb then venues.gates else excluded.gates end,
      enrichment_status = excluded.enrichment_status,
      provenance        = venues.provenance || excluded.provenance,
      last_enriched_at  = now(),
      updated_at        = now()
    returning ${sql.unsafe(VENUE_COLUMNS)}`;

  const stored = rows[0];
  for (const alias of v.aliases) await learnAlias(sql, stored.id, alias, "enrichment");
  for (const ext of v.externalIds) {
    await sql`
      insert into venue_external_ids (id, venue_id, provider, external_id)
      values (${newRecordId()}, ${stored.id}, ${ext.provider}, ${ext.externalId})
      on conflict (provider, external_id) do nothing`;
  }
  return stored;
}

/* ---------------- World Cup venue list (for the map's fallback) ----------------
   The map needs *a* venue with coordinates even when no fixture is currently
   "in focus". Rather than a separate scrape (apifyVenues.ts has no lat/lng at
   all — that was the actual bug), this reads whichever of the 16 known WC26
   venues are already resolved in the DB, and kicks off enrichment in the
   background for any that aren't yet — no live fixture required, since a
   venue's identity/location doesn't depend on a match being scheduled. */

export interface ResolvedWcVenue {
  id: string;
  canonicalName: string;
  latitude: number;
  longitude: number;
}

export async function listResolvedWorldCupVenues(): Promise<ResolvedWcVenue[]> {
  const sql = database();
  const names = WC_2026_VENUES.map((v) => normalizeVenueName(v.canonicalName));
  const rows = await sql<ResolvedWcVenue[]>`
    select id, canonical_name as "canonicalName", latitude, longitude
    from venues
    where normalized_name = any(${names}) and latitude is not null and longitude is not null
  `;
  return rows;
}

/** Fire-and-forget enrichment for whichever WC venues aren't stored (or lack
    coordinates) yet — safe to call on every request: resolveVenue() dedupes
    via an advisory lock plus the (normalized_name, country) unique index. */
export function ensureWorldCupVenuesResolving(alreadyResolved: ResolvedWcVenue[]): void {
  const done = new Set(alreadyResolved.map((v) => normalizeVenueName(v.canonicalName)));
  const missing = WC_2026_VENUES.filter((v) => !done.has(normalizeVenueName(v.canonicalName)));
  if (!missing.length) return;
  void Promise.allSettled(
    missing.map((v) =>
      resolveVenue({
        fixtureId: "wc2026-seed",
        competitionCode: "WC2026",
        kickoffAt: new Date().toISOString(),
        venueName: v.canonicalName,
        city: v.city,
        countryCode: v.countryCode,
        latitude: null,
        longitude: null,
      })
    )
  ).catch(() => {
    /* best-effort background seeding — a failed attempt just retries on the next request */
  });
}

async function learnAlias(
  sql: Db,
  venueId: string,
  alias: string | null | undefined,
  source: string,
): Promise<void> {
  const a = (alias ?? "").trim();
  if (!a) return;
  const normalized = normalizeVenueName(a);
  if (!normalized) return;
  await sql`
    insert into venue_aliases (id, venue_id, alias, normalized_alias, source)
    values (${newRecordId()}, ${venueId}, ${a}, ${normalized}, ${source})
    on conflict (normalized_alias, venue_id) do nothing`;
}

/* ---------------- read / refresh ---------------- */

export async function getVenueById(id: string): Promise<StoredVenue | null> {
  const sql = database();
  const rows = await sql<StoredVenue[]>`select ${sql.unsafe(VENUE_COLUMNS)} from venues where id = ${id} limit 1`;
  return rows[0] ?? null;
}

export async function refreshVenue(id: string): Promise<StoredVenue | null> {
  const sql = database();
  const existing = await getVenueById(id);
  if (!existing) return null;

  const fifaId = await sql<{ externalId: string }[]>`
    select external_id as "externalId" from venue_external_ids
    where venue_id = ${id} and provider = 'fifa' limit 1`;
  const input: FixtureVenueInput = {
    fixtureId: "refresh",
    competitionCode: "",
    kickoffAt: existing.updatedAt,
    venueName: existing.canonicalName,
    venueId: fifaId[0]?.externalId ?? null,
    city: existing.city,
    countryCode: existing.countryCode,
    latitude: existing.latitude,
    longitude: existing.longitude,
  };

  // Fetch enrichment OUTSIDE the transaction so we don't hold a DB connection
  // during slow external I/O.
  const enriched = await enrichFromSources(input);

  // Use advisory lock + direct UPDATE by known id. This avoids the orphan-ID
  // bug: the ON CONFLICT upsert uses (normalized_name, country_code) to match,
  // so if the enrichment returns a different canonical name the conflict misses
  // and inserts a new row, abandoning the old id and its aliases/external_ids.
  const lockKey = `refresh|${id}`;
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const boundaryJson = enriched.boundaryGeojson != null
      ? tx.json(enriched.boundaryGeojson as unknown as null) : null;
    const gatesJson = enriched.gates.length > 0
      ? tx.json(enriched.gates as unknown as null) : tx.json([]);
    const provenanceJson = tx.json(enriched.provenance as unknown as null);

    const rows = await (tx as unknown as Db)<StoredVenue[]>`
      update venues set
        canonical_name    = coalesce(${enriched.canonicalName}, canonical_name),
        normalized_name   = coalesce(${enriched.normalizedName}, normalized_name),
        fifa_display_name = coalesce(${enriched.fifaDisplayName}, fifa_display_name),
        city              = coalesce(${enriched.city}, city),
        country_code      = coalesce(${enriched.countryCode}, country_code),
        latitude          = coalesce(${enriched.latitude}, latitude),
        longitude         = coalesce(${enriched.longitude}, longitude),
        capacity          = coalesce(${enriched.capacity}, capacity),
        opening_year      = coalesce(${enriched.openingYear}, opening_year),
        surface           = coalesce(${enriched.surface}, surface),
        address           = coalesce(${enriched.address}, address),
        image_url         = coalesce(${enriched.imageUrl}, image_url),
        boundary_geojson  = coalesce(${boundaryJson}, boundary_geojson),
        gates             = case when ${gatesJson} = '[]'::jsonb then gates else ${gatesJson} end,
        enrichment_status = ${enriched.enrichmentStatus},
        provenance        = provenance || ${provenanceJson},
        last_enriched_at  = now(),
        updated_at        = now()
      where id = ${id}
      returning ${(tx as unknown as Db).unsafe(VENUE_COLUMNS)}`;

    if (!rows[0]) return null;

    // Learn new aliases and external ids from the refresh
    for (const alias of enriched.aliases) {
      await learnAlias(tx as unknown as Db, id, alias, "refresh");
    }
    for (const ext of enriched.externalIds) {
      await (tx as unknown as Db)`
        insert into venue_external_ids (id, venue_id, provider, external_id)
        values (${newRecordId()}, ${id}, ${ext.provider}, ${ext.externalId})
        on conflict (provider, external_id) do nothing`;
    }
    return rows[0];
  });
}

/* ---------------- helpers ---------------- */

function wcSeedHint(input: FixtureVenueInput): Partial<EnrichedVenue> | null {
  const norm = normalizeVenueName(input.venueName ?? "");
  if (!norm) return null;
  for (const v of WC_2026_VENUES) {
    const names = [v.canonicalName, ...v.aliases];
    if (names.some((n) => normalizeVenueName(n) === norm)) {
      return {
        canonicalName: v.canonicalName,
        city: v.city,
        countryCode: v.countryCode,
        aliases: [v.canonicalName, ...v.aliases],
      };
    }
  }
  return null;
}
