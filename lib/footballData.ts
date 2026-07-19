/* Server-only helpers for live football data. Both API keys are read from
   process.env and never sent to the client — routes in app/api/football/*
   proxy through these so the browser only ever sees normalized JSON. */

import { stadiumNameForTeam } from "./stadiumNames";
import { getStadiumInfo, type StadiumInfo } from "./stadiumGeo";
import { FEED_TTL_MS } from "./constants";
import { fetchWithTimeout } from "./server/http";

const FOOTBALL_DATA_BASE = "https://api.football-data.org/v4";
const SPORTMONKS_BASE = "https://api.sportmonks.com/v3/football";

/* Which competitions to show — env-overridable per deployment. The defaults
   match what the football-data.org / Sportmonks free tiers actually expose. */
const PRIMARY_COMPETITION = process.env.FOOTBALL_COMPETITION || "PL";
const SPORTMONKS_SECONDARY_LEAGUE_ID = Number(process.env.SPORTMONKS_LEAGUE_ID ?? 271);
const SPORTMONKS_LEAGUE_LABEL = process.env.SPORTMONKS_LEAGUE_LABEL || "Danish Superliga";

interface CacheEntry {
  expiresAt: number;
  promise: Promise<unknown>;
}

const cache = new Map<string, CacheEntry>();

/** TTL cache that stores the in-flight promise, so concurrent cold-cache
    callers share ONE upstream request (no stampede) and failures are never
    cached (the entry is evicted so the next caller retries). */
async function cached<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.promise as Promise<T>;
  const promise = fetcher().catch((err) => {
    if (cache.get(key)?.promise === promise) cache.delete(key);
    throw err;
  });
  cache.set(key, { expiresAt: Date.now() + ttlMs, promise });
  return promise;
}

function requireKeys() {
  const footballDataKey = process.env.FOOTBALL_DATA_API_KEY;
  const sportmonksKey = process.env.SPORTMONKS_API_KEY;
  if (!footballDataKey || !sportmonksKey) {
    throw new Error("Missing FOOTBALL_DATA_API_KEY or SPORTMONKS_API_KEY");
  }
  return { footballDataKey, sportmonksKey };
}

async function fdFetch(urlPath: string) {
  const { footballDataKey } = requireKeys();
  const res = await fetchWithTimeout(FOOTBALL_DATA_BASE + urlPath, {
    headers: { "X-Auth-Token": footballDataKey },
  }, 8_000);
  if (!res.ok) throw new Error("football-data.org " + res.status + " for " + urlPath);
  return res.json();
}

async function smFetch(urlPath: string, params: Record<string, string> = {}) {
  const { sportmonksKey } = requireKeys();
  const qs = new URLSearchParams({ api_token: sportmonksKey, ...params });
  const res = await fetchWithTimeout(SPORTMONKS_BASE + urlPath + "?" + qs.toString(), {}, 8_000);
  if (!res.ok) throw new Error("sportmonks.com " + res.status + " for " + urlPath);
  return res.json();
}

export interface LiveMatch {
  id: number;
  status: string;
  minute: number | null;
  utcDate: string;
  competition: string;
  home: { name: string; tla: string | null; crest: string | null };
  away: { name: string; tla: string | null; crest: string | null };
  scoreHome: number | null;
  scoreAway: number | null;
  venue: StadiumInfo | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeMatch(m: any): Omit<LiveMatch, "venue"> {
  return {
    id: m.id,
    status: m.status,
    minute: m.minute ?? null,
    utcDate: m.utcDate,
    competition: m.competition?.name ?? "",
    home: { name: m.homeTeam.shortName || m.homeTeam.name, tla: m.homeTeam.tla ?? null, crest: m.homeTeam.crest ?? null },
    away: { name: m.awayTeam.shortName || m.awayTeam.name, tla: m.awayTeam.tla ?? null, crest: m.awayTeam.crest ?? null },
    scoreHome: m.score?.fullTime?.home ?? null,
    scoreAway: m.score?.fullTime?.away ?? null,
  };
}

/** Attaches the home team's real-world stadium (live from the Zyla Stadiums
    API, cached indefinitely — venue data never changes) to each match. */
async function attachVenues(matches: Omit<LiveMatch, "venue">[]): Promise<LiveMatch[]> {
  return Promise.all(
    matches.map(async (m) => {
      const stadiumName = stadiumNameForTeam(m.home);
      const venue = stadiumName ? await getStadiumInfo(stadiumName) : null;
      return { ...m, venue };
    })
  );
}

/** Live matches if any Premier League/top-tier fixture is in play right now,
    else the nearest upcoming Premier League fixtures, else the most recent
    finished ones. Never fabricated — reflects whatever the API actually has. */
export async function getLiveScores(): Promise<{ source: "live" | "upcoming" | "finished"; matches: LiveMatch[] }> {
  return cached("scores", FEED_TTL_MS.scores, async () => {
    const live = await fdFetch("/matches?status=LIVE,PAUSED");
    if (live.matches?.length) {
      return { source: "live" as const, matches: await attachVenues(live.matches.slice(0, 3).map(normalizeMatch)) };
    }

    const upcoming = await fdFetch(`/competitions/${PRIMARY_COMPETITION}/matches?status=SCHEDULED`);
    if (upcoming.matches?.length) {
      const sorted = [...upcoming.matches].sort(
        (a, b) => new Date(a.utcDate).getTime() - new Date(b.utcDate).getTime()
      );
      return { source: "upcoming" as const, matches: await attachVenues(sorted.slice(0, 3).map(normalizeMatch)) };
    }

    const finished = await fdFetch(`/competitions/${PRIMARY_COMPETITION}/matches?status=FINISHED`);
    const sorted = [...(finished.matches ?? [])].sort(
      (a, b) => new Date(b.utcDate).getTime() - new Date(a.utcDate).getTime()
    );
    return { source: "finished" as const, matches: await attachVenues(sorted.slice(0, 3).map(normalizeMatch)) };
  });
}

export interface StandingsRow {
  position: number;
  team: { name: string; tla: string | null; crest: string | null };
  playedGames: number;
  won: number;
  draw: number;
  lost: number;
  points: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function extractTable(data: any): StandingsRow[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const total = (data.standings ?? []).find((s: any) => s.type === "TOTAL") ?? data.standings?.[0];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (total ? total.table : []).map((row: any) => ({
    position: row.position,
    team: { name: row.team.shortName || row.team.name, tla: row.team.tla ?? null, crest: row.team.crest ?? null },
    playedGames: row.playedGames,
    won: row.won,
    draw: row.draw,
    lost: row.lost,
    points: row.points,
  }));
}

/** Live Premier League table. If the current season hasn't kicked off yet
    (every team shows 0 played, e.g. mid-summer), falls back to the most
    recently completed season's final table instead of showing an all-zero
    placeholder — still real data, just the latest table that actually has
    results in it. */
export async function getStandings(): Promise<{ competition: string; season: number; table: StandingsRow[] }> {
  return cached("standings", FEED_TTL_MS.standings, async () => {
    const data = await fdFetch(`/competitions/${PRIMARY_COMPETITION}/standings`);
    let table = extractTable(data);
    let seasonStart = data.season?.startDate;

    // Season not started yet (all zeros) → show the last completed season's
    // final table instead. Guard the date math: an absent startDate would
    // otherwise turn into NaN and a `?season=NaN` request upstream.
    const startYear = seasonStart ? new Date(seasonStart).getFullYear() : NaN;
    if (Number.isFinite(startYear) && table.length > 0 && table.every((row) => row.playedGames === 0)) {
      const prior = await fdFetch(`/competitions/${PRIMARY_COMPETITION}/standings?season=` + (startYear - 1));
      const priorTable = extractTable(prior);
      if (priorTable.length > 0) {
        table = priorTable;
        seasonStart = prior.season?.startDate;
      }
    }

    return {
      competition: data.competition.name,
      season: seasonStart ? new Date(seasonStart).getFullYear() : 0,
      table,
    };
  });
}

export interface SecondaryFixture {
  id: number;
  league: string;
  startingAt: string;
  home: { name: string; crest: string | null } | null;
  away: { name: string; crest: string | null } | null;
}

/** Sportmonks fixtures for the configured secondary league (free tier only
    actually exposes the Danish Superliga at request time — the default). */
export async function getSecondaryFixtures(): Promise<{ league: string; fixtures: SecondaryFixture[] }> {
  return cached("fixtures-secondary", FEED_TTL_MS.fixtures, async () => {
    const today = new Date().toISOString().slice(0, 10);
    const later = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const data = await smFetch("/fixtures/between/" + today + "/" + later, { include: "participants" });
    const fixtures = (data.data ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((f: any) => f.league_id === SPORTMONKS_SECONDARY_LEAGUE_ID)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .sort((a: any, b: any) => new Date(a.starting_at).getTime() - new Date(b.starting_at).getTime())
      .slice(0, 3)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((f: any) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const home = (f.participants ?? []).find((p: any) => p.meta?.location === "home");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const away = (f.participants ?? []).find((p: any) => p.meta?.location === "away");
        return {
          id: f.id,
          league: SPORTMONKS_LEAGUE_LABEL,
          startingAt: f.starting_at,
          home: home ? { name: home.name, crest: home.image_path ?? null } : null,
          away: away ? { name: away.name, crest: away.image_path ?? null } : null,
        };
      });
    return { league: SPORTMONKS_LEAGUE_LABEL, fixtures };
  });
}
