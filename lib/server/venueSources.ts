import "server-only";
import { getStadiumInfo } from "../stadiumGeo";
import type { FixtureVenueInput, OsmVenue, WikidataVenue, ZylaVenue } from "../venueMatch";

/* External enrichment sources for a never-seen venue. Called ONCE per venue
   (lib/server/venues.ts guards with an advisory lock + DB uniqueness), then
   never again unless a refresh is requested.

   Free, no key: OpenStreetMap (Nominatim) + Wikidata (reached via OSM's
   `wikidata=` tag — a precise chain, no fuzzy Wikidata search).
   Optional, key-gated: Zyla (reuses the existing lib/stadiumGeo client); if
   ZYLA_API_KEY is absent the system still enriches from OSM + Wikidata.

   Politeness: descriptive User-Agent (Nominatim/Wikidata require it),
   per-call timeout, one backoff retry, and callers must never let a source
   failure abort the whole enrichment (Promise.allSettled upstream). */

/* Global OSM rate limiter — Nominatim policy requires ≤1 request per second.
   The advisory lock in venues.ts serializes resolution of the SAME venue,
   but concurrent resolution of DIFFERENT venues would all fire Nominatim
   lookups simultaneously. This promise-chain serializer ensures no more than
   one OSM outbound request is in-flight at a time, with a 1s gap between. */
const OSM_MIN_GAP_MS = 1100; // slightly over 1s for safety margin
let osmLastCall = 0;
let osmQueue: Promise<void> = Promise.resolve();

function osmThrottle<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    osmQueue = osmQueue.then(async () => {
      const elapsed = Date.now() - osmLastCall;
      if (elapsed < OSM_MIN_GAP_MS) {
        await new Promise((r) => setTimeout(r, OSM_MIN_GAP_MS - elapsed));
      }
      osmLastCall = Date.now();
      try {
        resolve(await fn());
      } catch (err) {
        reject(err);
      }
    });
  });
}

function userAgent(): string {
  const origin = process.env.PUBLIC_APP_ORIGIN || "https://stadiumsense.example";
  const contact = process.env.OSM_CONTACT_EMAIL ? ` ${process.env.OSM_CONTACT_EMAIL}` : "";
  return `StadiumSense/1.0 (+${origin};${contact})`;
}

async function fetchJson(
  url: string,
  opts: { timeoutMs?: number; headers?: Record<string, string> } = {},
): Promise<unknown> {
  const { timeoutMs = 8000, headers = {} } = opts;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { "user-agent": userAgent(), accept: "application/json", ...headers },
      });
      if (!res.ok) {
        // 4xx is deterministic — don't retry; 5xx/429 may be transient.
        if (res.status < 500 && res.status !== 429) return null;
        throw new Error(`HTTP ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
    // brief backoff before the single retry
    await new Promise((r) => setTimeout(r, 400));
  }
  throw lastErr ?? new Error("fetch failed");
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const stripped = value.replace(/[^0-9.\-]/g, "");
    if (!stripped) return null; // "" → Number("") === 0; reject it
    const n = Number(stripped);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/* ---------------- OpenStreetMap (Nominatim) ---------------- */

interface NominatimHit {
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  namedetails?: Record<string, string>;
  extratags?: Record<string, string>;
  address?: Record<string, string>;
  display_name?: string;
}

export async function lookupVenueFromOsm(input: FixtureVenueInput): Promise<OsmVenue | null> {
  const name = (input.venueName ?? "").trim();
  if (!name) return null;
  const q = [name, input.city ?? ""].filter(Boolean).join(", ");
  const params = new URLSearchParams({
    q,
    format: "jsonv2",
    limit: "1",
    addressdetails: "1",
    namedetails: "1",
    extratags: "1",
  });
  if (input.countryCode) params.set("countrycodes", input.countryCode.toLowerCase());

  const data = (await osmThrottle(() =>
    fetchJson(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      timeoutMs: 8000,
    }),
  )) as NominatimHit[] | null;
  const hit = Array.isArray(data) ? data[0] : null;
  if (!hit || !hit.osm_type || hit.osm_id === undefined) return null;

  const extra = hit.extratags ?? {};
  const names = hit.namedetails ?? {};
  const addr = hit.address ?? {};
  const openingYear = (() => {
    const raw = extra["start_date"] ?? extra["opening_date"];
    const year = raw ? Number(String(raw).slice(0, 4)) : NaN;
    return Number.isFinite(year) ? year : null;
  })();

  return {
    osmType: hit.osm_type,
    osmId: hit.osm_id,
    name: hit.name ?? names["name"] ?? null,
    officialName: names["official_name"] ?? extra["official_name"] ?? null,
    latitude: toNumber(hit.lat),
    longitude: toNumber(hit.lon),
    capacity: toNumber(extra["capacity"]),
    openingYear,
    surface: extra["surface"] ?? null,
    address: hit.display_name ?? ([addr["city"], addr["state"], addr["country"]].filter(Boolean).join(", ") || null),
    // Boundary polygon + entrance/gate nodes come from an Overpass call added
    // in the map wave (where they're rendered and verifiable). Enrichment of
    // venue *identity/facts* doesn't need them.
    boundaryGeojson: null,
    gates: [],
    wikidataId: extra["wikidata"] ?? null,
  };
}

/* ---------------- Wikidata (via OSM's wikidata tag) ---------------- */

export async function lookupVenueFromWikidata(qid: string | null): Promise<WikidataVenue | null> {
  if (!qid || !/^Q\d+$/.test(qid)) return null;
  const data = (await fetchJson(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`, {
    timeoutMs: 8000,
  })) as { entities?: Record<string, WdEntity> } | null;
  const entity = data?.entities?.[qid];
  if (!entity) return null;

  const claims = entity.claims ?? {};
  const capacity = toNumber(claimValue(claims, "P1083", "amount"));
  const coord = claimCoord(claims, "P625");
  const inception = claimValue(claims, "P571", "time"); // "+2010-01-01T00:00:00Z"
  const openingYear = typeof inception === "string" ? Number(inception.slice(1, 5)) || null : null;
  const image = claimValue(claims, "P18", "raw");
  const surface = claimLabelless(claims, "P548"); // sometimes present; best-effort
  const label = entity.labels?.en?.value ?? null;

  return {
    qid,
    name: label,
    capacity,
    latitude: coord?.lat ?? null,
    longitude: coord?.lng ?? null,
    openingYear,
    surface,
    imageUrl: image
      ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(String(image))}`
      : null,
  };
}

interface WdEntity {
  labels?: Record<string, { value: string }>;
  claims?: Record<string, WdClaim[]>;
}
interface WdClaim {
  mainsnak?: { datavalue?: { value?: unknown } };
}

function firstDatavalue(claims: Record<string, WdClaim[]>, prop: string): unknown {
  const arr = claims[prop];
  if (!Array.isArray(arr) || !arr.length) return undefined;
  return arr[0]?.mainsnak?.datavalue?.value;
}
function claimValue(claims: Record<string, WdClaim[]>, prop: string, kind: "amount" | "time" | "raw") {
  const v = firstDatavalue(claims, prop);
  if (v === undefined) return null;
  if (kind === "raw") return v as string;
  if (typeof v === "object" && v !== null && kind in v) return (v as Record<string, unknown>)[kind] as string;
  return null;
}
function claimCoord(claims: Record<string, WdClaim[]>, prop: string): { lat: number; lng: number } | null {
  const v = firstDatavalue(claims, prop);
  if (v && typeof v === "object" && "latitude" in v && "longitude" in v) {
    const o = v as { latitude: number; longitude: number };
    return { lat: o.latitude, lng: o.longitude };
  }
  return null;
}
function claimLabelless(claims: Record<string, WdClaim[]>, prop: string): string | null {
  const v = firstDatavalue(claims, prop);
  if (v && typeof v === "object" && "id" in v) return String((v as { id: unknown }).id);
  return null;
}

/* ---------------- Zyla (optional, reuses existing client) ---------------- */

export async function lookupVenueFromZyla(input: FixtureVenueInput): Promise<ZylaVenue | null> {
  const name = (input.venueName ?? "").trim();
  if (!name) return null;
  if (!process.env.ZYLA_API_KEY) return null; // no key -> skip, OSM+Wikidata still enrich
  try {
    const info = await getStadiumInfo(name);
    if (!info) return null;
    return {
      name: info.stadium ?? null,
      city: info.city ?? null,
      country: info.country ?? null,
      capacity: info.capacity ?? null,
      latitude: typeof info.lat === "number" ? info.lat : null,
      longitude: typeof info.lng === "number" ? info.lng : null,
    };
  } catch {
    return null;
  }
}
