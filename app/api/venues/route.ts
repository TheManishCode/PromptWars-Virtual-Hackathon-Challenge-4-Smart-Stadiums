import { getWorldCupVenues } from "@/lib/apifyVenues";

// No per-IP limiter here: getWorldCupVenues() only ever runs ONE scrape at a
// time (in-flight dedupe) and caches for 24h, so request volume can't
// amplify into paid actor runs — and a floor 429s dev double-mount fetches.
export async function GET() {
  try {
    const venues = await getWorldCupVenues();
    return Response.json({ venues }, { headers: { "cache-control": "public, max-age=3600, stale-while-revalidate=86400" } });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to reach the venue data source" }, { status: 502 });
  }
}
