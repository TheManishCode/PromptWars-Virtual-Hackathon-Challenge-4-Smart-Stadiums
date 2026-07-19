import { selectFocusedFixture, type FocusFixture } from "@/lib/venueMatch";
import { resolveVenue } from "@/lib/server/venues";
import { databaseUnavailable, DatabaseNotConfiguredError } from "@/lib/server/db";
import type { FixtureVenueInput } from "@/lib/venueMatch";

/* GET /api/focus — returns the focused match and venue for the current moment.
   Public read endpoint. Uses live fixture data + the venue resolver to provide
   a single source of truth for what the frontend should be showing.

   When the database is not configured, falls back to a minimal response using
   in-memory football data (existing footballData.ts pattern). */

export async function GET() {
  const now = new Date();

  try {
    // Try to get fixtures from existing football data provider
    const { getLiveScores } = await import("@/lib/footballData");
    const { source, matches } = await getLiveScores();

    // Convert matches to FocusFixture format for selection
    const fixtures: FocusFixture[] = matches.map((m) => ({
      id: m.id,
      status: m.status,
      kickoffAt: m.utcDate,
      venueName: m.venue?.stadium ?? null,
    }));

    const focused = selectFocusedFixture(fixtures, now);
    if (!focused) {
      return Response.json({
        primary: null,
        active: [],
        generatedAt: now.toISOString(),
        dataState: matches.length > 0 ? "scheduled" : "unavailable",
      }, { headers: { "cache-control": "public, max-age=60, stale-while-revalidate=120" } });
    }

    // Try to resolve venue from the database
    let venue = null;
    const focusedMatch = matches.find((m) => m.id === focused.id);
    if (focusedMatch?.venue) {
      try {
        const input: FixtureVenueInput = {
          fixtureId: String(focused.id),
          competitionCode: focusedMatch.competition || "",
          kickoffAt: focused.kickoffAt,
          venueName: focusedMatch.venue.stadium,
          city: focusedMatch.venue.city ?? null,
          latitude: focusedMatch.venue.lat,
          longitude: focusedMatch.venue.lng,
        };
        venue = await resolveVenue(input);
      } catch (err) {
        if (!(err instanceof DatabaseNotConfiguredError)) {
          console.error("Venue resolution failed during focus:", err);
        }
        // Serve without enriched venue — not a fatal error
      }
    }

    // Build active matches list
    const liveStatuses = new Set(["LIVE", "IN_PLAY", "PAUSED"]);
    const activeMatches = matches
      .filter((m) => liveStatuses.has(m.status.toUpperCase()))
      .map((m) => ({
        fixtureId: String(m.id),
        status: m.status,
        kickoffAt: m.utcDate,
        competition: m.competition,
        home: m.home,
        away: m.away,
        scoreHome: m.scoreHome,
        scoreAway: m.scoreAway,
        venueName: m.venue?.stadium ?? null,
      }));

    return Response.json({
      primary: {
        fixtureId: String(focused.id),
        status: focused.status,
        kickoffAt: focused.kickoffAt,
        venueName: focused.venueName,
        venue: venue ? {
          id: venue.id,
          canonicalName: venue.canonicalName,
          latitude: venue.latitude,
          longitude: venue.longitude,
          capacity: venue.capacity,
          enrichmentStatus: venue.enrichmentStatus,
        } : null,
        match: focusedMatch ? {
          home: focusedMatch.home,
          away: focusedMatch.away,
          scoreHome: focusedMatch.scoreHome,
          scoreAway: focusedMatch.scoreAway,
          competition: focusedMatch.competition,
        } : null,
      },
      active: activeMatches,
      generatedAt: now.toISOString(),
      dataState: source === "live" ? "live" : "scheduled",
    }, { headers: { "cache-control": "public, max-age=30, stale-while-revalidate=60" } });
  } catch (err) {
    const dbFallback = databaseUnavailable(err);
    if (dbFallback) return dbFallback;

    console.error("Focus endpoint error:", err);
    return Response.json({
      primary: null,
      active: [],
      generatedAt: now.toISOString(),
      dataState: "unavailable",
    }, { status: 200 });
  }
}
