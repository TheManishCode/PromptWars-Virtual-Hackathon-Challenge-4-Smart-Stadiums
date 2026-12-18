import { databaseUnavailable } from "@/lib/server/db";
import { ensureWorldCupVenuesResolving, listResolvedWorldCupVenues } from "@/lib/server/venues";

/* GET /api/navigation/venues — the map's fallback when no fixture is
   currently in focus. Returns whichever of the 16 World Cup 2026 venues are
   already resolved (real coordinates, from OSM/Zyla/Wikidata), and kicks off
   background enrichment for any that aren't yet, so the list is complete by
   the next request rather than a fan waiting on live enrichment mid-visit. */
export async function GET() {
  try {
    const venues = await listResolvedWorldCupVenues();
    ensureWorldCupVenuesResolving(venues);
    return Response.json(
      { venues, totalKnown: 16 },
      { headers: { "cache-control": "public, max-age=60, stale-while-revalidate=300" } }
    );
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ venues: [], totalKnown: 16 });
  }
}
