/* Central knobs for values that used to be scattered as magic numbers.
   Client-safe (no secrets, no env reads) — imported by both components and
   server helpers so the two sides can never drift apart. */

/** Server-side cache TTLs for each live feed. The client polls each feed at
    the same cadence (hooks/useLiveFootballData.ts), so a poll lands just as
    the cache expires — one upstream call per TTL window, not per client. */
export const FEED_TTL_MS = {
  scores: 60_000,
  standings: 5 * 60_000,
  fixtures: 5 * 60_000,
  /** client poll cadence for World Cup venues; the server caches the
      (very slow) Apify scrape itself for 24h — see lib/apifyVenues.ts */
  venues: 30 * 60_000,
} as const;

/** Minimum interval between calls per AI feature, enforced identically on
    the client (hooks/useRateLimitedAction.ts) and per-IP on the server
    (lib/rateLimit.ts) — one number to change, both sides follow. */
export const AI_MIN_INTERVAL_MS = {
  "fan-chat": 2500,
  "sop-chat": 2500,
  "route-finder": 2500,
  "incident-triage": 3000,
  "shift-briefing": 5000,
  "advisory-broadcast": 3000,
  "evac-draft": 5000,
  "translate-page": 5000,
} as const;

/** Live venue map defaults. The fallback stadium renders only until the
    first live/next match resolves to a real venue. */
export const MAP_CONFIG = {
  fallbackStadium: { stadium: "Emirates Stadium", city: "London", lat: 51.5549, lng: -0.1084 },
  defaultZoom: 17,
  minZoom: 15,
  maxZoom: 19,
  tileUrl: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  tileAttribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
} as const;

/** How wide the fictional venue graph is drawn on the real map — the 0–100
    grid in lib/logic.js spans this many meters around the stadium center. */
export const VENUE_FOOTPRINT_METERS = 220;
