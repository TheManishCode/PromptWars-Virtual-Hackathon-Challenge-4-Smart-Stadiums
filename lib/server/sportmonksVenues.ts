import "server-only";
import { fetchWithTimeout } from "./http";
import type { FixtureVenueInput } from "../venueMatch";

/* SportMonks venue enrichment client. Primary source for stadium core metadata:
   venue/provider ID, canonical name, capacity, latitude, longitude, address,
   city, surface, image URL, and national-team stadium flag.

   The SportMonks key is read from process.env and never sent to the browser.
   If SPORTMONKS_API_KEY is not configured, all lookups return null gracefully. */

const SPORTMONKS_BASE = "https://api.sportmonks.com/v3/football";

export interface SportMonksVenue {
  providerId: number;
  name: string | null;
  city: string | null;
  address: string | null;
  zipcode: string | null;
  state: string | null;
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
  capacity: number | null;
  surface: string | null;
  imageUrl: string | null;
  nationalTeamVenue: boolean | null;
}

/** Look up a venue in SportMonks by searching for a name match.
 *  Returns null if SPORTMONKS_API_KEY is not configured or lookup fails. */
export async function lookupVenueFromSportMonks(
  input: FixtureVenueInput,
): Promise<SportMonksVenue | null> {
  const key = process.env.SPORTMONKS_API_KEY;
  if (!key) return null;

  const name = (input.venueName ?? "").trim();
  if (!name) return null;

  try {
    const params = new URLSearchParams({
      api_token: key,
      search: name,
    });
    const res = await fetchWithTimeout(
      `${SPORTMONKS_BASE}/venues/search/${encodeURIComponent(name)}?${params.toString()}`,
      {},
      8_000,
    );
    if (!res.ok) {
      if (res.status === 429) {
        console.warn("SportMonks rate limit hit for venue search");
      }
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await res.json();
    const venues = data.data;
    if (!Array.isArray(venues) || venues.length === 0) return null;

    // Pick the first result (best match by SportMonks' ranking)
    const v = venues[0];
    return parseVenueResponse(v);
  } catch (err) {
    console.error("SportMonks venue lookup failed:", err);
    return null;
  }
}

/** Look up a venue in SportMonks by its provider ID.
 *  Returns null if SPORTMONKS_API_KEY is not configured or lookup fails. */
export async function getVenueByProviderId(
  providerId: number,
): Promise<SportMonksVenue | null> {
  const key = process.env.SPORTMONKS_API_KEY;
  if (!key) return null;

  try {
    const params = new URLSearchParams({ api_token: key });
    const res = await fetchWithTimeout(
      `${SPORTMONKS_BASE}/venues/${providerId}?${params.toString()}`,
      {},
      8_000,
    );
    if (!res.ok) return null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await res.json();
    const v = data.data;
    if (!v) return null;
    return parseVenueResponse(v);
  } catch (err) {
    console.error("SportMonks venue fetch failed:", err);
    return null;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseVenueResponse(v: any): SportMonksVenue {
  const lat = parseCoordinate(v.latitude);
  const lng = parseCoordinate(v.longitude);
  const cap = parseCapacity(v.capacity);

  return {
    providerId: v.id ?? 0,
    name: emptyToNull(v.name),
    city: emptyToNull(v.city_name ?? v.city),
    address: emptyToNull(v.address),
    zipcode: emptyToNull(v.zipcode),
    state: emptyToNull(v.state ?? v.region),
    countryCode: emptyToNull(v.country_id ? null : null), // SportMonks returns country_id (numeric), not ISO code
    latitude: lat,
    longitude: lng,
    capacity: cap,
    surface: emptyToNull(v.surface),
    imageUrl: emptyToNull(v.image_path),
    nationalTeamVenue: typeof v.national_team === "boolean" ? v.national_team : null,
  };
}

function emptyToNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseCoordinate(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value >= -90 && value <= 90) return value; // could be lat
    if (value >= -180 && value <= 180) return value; // could be lng
    return null; // out of bounds
  }
  if (typeof value === "string") {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return n;
  }
  return null;
}

function parseCapacity(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 200000) {
    return value;
  }
  if (typeof value === "string") {
    const n = Number(value.replace(/[^0-9]/g, ""));
    if (Number.isFinite(n) && n > 0 && n <= 200000) return n;
  }
  return null;
}
