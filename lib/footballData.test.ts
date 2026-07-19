import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMatch, extractTable } from "./footballData";

test("normalizeMatch maps the football-data.org shape, preferring short names", () => {
  const m = normalizeMatch({
    id: 42,
    status: "IN_PLAY",
    minute: 67,
    utcDate: "2026-07-17T18:00:00Z",
    competition: { name: "Premier League" },
    homeTeam: { shortName: "Arsenal", name: "Arsenal FC", tla: "ARS", crest: "https://x/ars.png" },
    awayTeam: { name: "Liverpool FC", tla: null },
    score: { fullTime: { home: 2, away: 1 } },
  });
  assert.equal(m.id, 42);
  assert.equal(m.minute, 67);
  assert.equal(m.home.name, "Arsenal");
  assert.equal(m.away.name, "Liverpool FC"); // no shortName → full name
  assert.equal(m.away.tla, null);
  assert.equal(m.scoreHome, 2);
  assert.equal(m.scoreAway, 1);
});

test("normalizeMatch tolerates missing score/competition/minute", () => {
  const m = normalizeMatch({
    id: 1,
    status: "SCHEDULED",
    utcDate: "2026-08-01T12:00:00Z",
    homeTeam: { name: "A" },
    awayTeam: { name: "B" },
  });
  assert.equal(m.minute, null);
  assert.equal(m.competition, "");
  assert.equal(m.scoreHome, null);
  assert.equal(m.scoreAway, null);
});

const row = (position: number, name: string, played: number, points: number) => ({
  position,
  team: { shortName: name, name: name + " FC", tla: name.slice(0, 3).toUpperCase(), crest: null },
  playedGames: played,
  won: 0,
  draw: 0,
  lost: 0,
  points,
});

test("extractTable picks the TOTAL standings block", () => {
  const table = extractTable({
    standings: [
      { type: "HOME", table: [row(1, "Wrong", 9, 9)] },
      { type: "TOTAL", table: [row(1, "Arsenal", 10, 30), row(2, "Leeds", 10, 27)] },
    ],
  });
  assert.equal(table.length, 2);
  assert.equal(table[0].team.name, "Arsenal");
  assert.equal(table[0].points, 30);
});

test("extractTable falls back to the first block and to empty on junk", () => {
  const fallback = extractTable({ standings: [{ type: "HOME", table: [row(1, "Solo", 1, 3)] }] });
  assert.equal(fallback.length, 1);
  assert.deepEqual(extractTable({}), []);
});
