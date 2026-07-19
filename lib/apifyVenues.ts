/* Real FIFA World Cup 2026 host venue data, scraped from api.fifa.com by a
   dedicated Apify actor task and fetched here via Apify's run-sync-get-
   dataset-items endpoint. This actually runs the actor synchronously, which
   takes real time (tens of seconds) — cached for a full day since host venue
   data for a fixed tournament doesn't change hour to hour. */

const APIFY_TASK = process.env.APIFY_VENUES_TASK || "benign_hindrance~fifa-wc-2026-venue-stadium-scraper-task";
const APIFY_RUN_SYNC_URL = `https://api.apify.com/v2/actor-tasks/${APIFY_TASK}/run-sync-get-dataset-items`;
const RUN_TIMEOUT_MS = Number(process.env.APIFY_RUN_TIMEOUT_MS ?? 90_000);

export interface WorldCupVenue {
  id: string;
  stadium: string;
  city: string;
  country: string;
  roofType: string | null;
  matchesAssigned: number | null;
}

interface CacheEntry {
  expiresAt: number;
  data: WorldCupVenue[];
}

let cache: CacheEntry | null = null;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeVenue(v: any): WorldCupVenue {
  return {
    id: String(v.id_stadium),
    stadium: v.stadium_name,
    city: v.city_name,
    country: v.country_name,
    roofType: v.roof_type ?? null,
    matchesAssigned: typeof v.matches_assigned === "number" ? v.matches_assigned : null,
  };
}

async function runScraper(token: string): Promise<WorldCupVenue[]> {
  // The actor task actually runs synchronously on this request (tens of
  // seconds), not a cheap proxy call — give it real headroom before aborting.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RUN_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${APIFY_RUN_SYNC_URL}?token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error("Apify venue scraper " + res.status);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const items = (await res.json()) as any[];
  return items.map(normalizeVenue);
}

// Only ever run ONE scrape at a time — concurrent cold-cache callers (or
// 30-min client polls during an outage) all await the same in-flight run
// instead of each triggering their own 90-second actor execution.
let inFlight: Promise<WorldCupVenue[]> | null = null;

export async function getWorldCupVenues(): Promise<WorldCupVenue[]> {
  if (cache && cache.expiresAt > Date.now()) return cache.data;

  const token = process.env.APIFY_API_TOKEN;
  if (!token) return [];

  if (!inFlight) {
    inFlight = runScraper(token)
      .then((venues) => {
        cache = { expiresAt: Date.now() + CACHE_TTL_MS, data: venues };
        return venues;
      })
      .catch((err) => {
        // Serve the last good data through an outage rather than failing —
        // tournament venue lists don't go stale in an afternoon.
        if (cache) {
          console.error("Apify venue refresh failed, serving previous data:", err);
          cache = { expiresAt: Date.now() + CACHE_TTL_MS, data: cache.data };
          return cache.data;
        }
        throw err;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}
