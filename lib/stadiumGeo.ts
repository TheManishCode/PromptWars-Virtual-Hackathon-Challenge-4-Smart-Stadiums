/* Live stadium geo/capacity lookups via the Zyla API Hub "World Soccer
   Stadiums API" (arena info lookup endpoint) — real coordinates, capacity,
   city and country fetched at request time, not hardcoded. Stadium physical
   data never changes, so results are cached indefinitely per process rather
   than re-fetched on every scores poll. */

const ZYLA_ARENA_LOOKUP_URL = "https://zylalabs.com/api/5275/world+soccer+stadiums+api/6801/arena+info+lookup";
import { fetchWithTimeout } from "./server/http";

export interface StadiumInfo {
  stadium: string;
  city: string;
  country: string;
  capacity: number | null;
  lat: number;
  lng: number;
}

/* Successful lookups are cached forever (stadium coordinates don't move).
   FAILED lookups are cached only briefly: a transient Zyla outage must not
   pin a venue to "unknown" for the process lifetime. The in-flight promise
   is what's cached, so concurrent misses share one upstream request. */
const FAILURE_TTL_MS = 10 * 60_000;

interface GeoCacheEntry {
  expiresAt: number; // Infinity for successful lookups
  promise: Promise<StadiumInfo | null>;
}

const cache = new Map<string, GeoCacheEntry>();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseZylaResponse(raw: any): any {
  // The live API wraps its JSON object in a single-element array of a JSON
  // STRING (not a parsed object) rather than the array-of-objects its own
  // docs show — parse defensively for either shape.
  const first = Array.isArray(raw) ? raw[0] : raw;
  return typeof first === "string" ? JSON.parse(first) : first;
}

async function lookupStadium(stadiumName: string, apiKey: string): Promise<StadiumInfo | null> {
  try {
    const url = ZYLA_ARENA_LOOKUP_URL + "?stadium=" + encodeURIComponent(stadiumName);
    const res = await fetchWithTimeout(url, { headers: { Authorization: `Bearer ${apiKey}` } }, 8_000);
    if (!res.ok) throw new Error("Zyla stadiums API " + res.status + " for " + stadiumName);
    const parsed = parseZylaResponse(await res.json());

    const lat = Number(parsed.latitude);
    const lng = Number(parsed.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error("Zyla response missing coordinates");

    return {
      stadium: parsed.stadium_name || parsed.stadium || stadiumName,
      city: parsed.city || "",
      country: parsed.country || "",
      capacity: Number.isFinite(Number(parsed.capacity)) ? Number(parsed.capacity) : null,
      lat,
      lng,
    };
  } catch (err) {
    console.error("getStadiumInfo failed for " + stadiumName + ":", err);
    return null;
  }
}

export async function getStadiumInfo(stadiumName: string): Promise<StadiumInfo | null> {
  const hit = cache.get(stadiumName);
  if (hit && hit.expiresAt > Date.now()) return hit.promise;

  const apiKey = process.env.ZYLA_API_KEY;
  if (!apiKey) return null;

  const promise = lookupStadium(stadiumName, apiKey).then((info) => {
    // Re-stamp the entry once the outcome is known: hits live forever,
    // misses expire so a transient failure can recover.
    cache.set(stadiumName, {
      expiresAt: info ? Infinity : Date.now() + FAILURE_TTL_MS,
      promise: Promise.resolve(info),
    });
    return info;
  });
  cache.set(stadiumName, { expiresAt: Date.now() + FAILURE_TTL_MS, promise });
  return promise;
}
