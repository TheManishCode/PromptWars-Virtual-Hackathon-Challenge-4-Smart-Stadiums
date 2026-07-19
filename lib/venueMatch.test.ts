import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeVenueName,
  isValidCoordinate,
  isValidCapacity,
  uniqueStrings,
  distanceMeters,
  mergeVenueSources,
  selectFocusedFixture,
  importanceScore,
  type FixtureVenueInput,
  type OsmVenue,
  type ZylaVenue,
  type WikidataVenue,
  type FocusFixture,
} from "./venueMatch";

/* ---------- normalizeVenueName ---------- */

describe("normalizeVenueName", () => {
  it("lowercases and strips diacritics", () => {
    assert.equal(normalizeVenueName("Stade de France"), "de france");
  });
  it("strips common stadium words", () => {
    assert.equal(normalizeVenueName("MetLife Stadium"), "metlife");
    assert.equal(normalizeVenueName("Estadio Azteca"), "azteca");
    assert.equal(normalizeVenueName("Allianz Arena"), "allianz");
  });
  it("returns empty for empty input", () => {
    assert.equal(normalizeVenueName(""), "");
  });
  it("handles null-like input via || fallback", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    assert.equal(normalizeVenueName(null as any), "");
  });
  it("collapses punctuation to spaces", () => {
    assert.equal(normalizeVenueName("AT&T Stadium"), "at t");
  });
});

/* ---------- isValidCoordinate ---------- */

describe("isValidCoordinate", () => {
  it("accepts valid coordinates", () => {
    assert.ok(isValidCoordinate(40.8128, -74.0742));
  });
  it("rejects lat > 90", () => {
    assert.ok(!isValidCoordinate(91, 0));
  });
  it("rejects lng > 180", () => {
    assert.ok(!isValidCoordinate(0, 181));
  });
  it("rejects null", () => {
    assert.ok(!isValidCoordinate(null, null));
  });
  it("rejects NaN", () => {
    assert.ok(!isValidCoordinate(NaN, 0));
  });
  it("accepts boundary values", () => {
    assert.ok(isValidCoordinate(-90, -180));
    assert.ok(isValidCoordinate(90, 180));
  });
});

/* ---------- isValidCapacity ---------- */

describe("isValidCapacity", () => {
  it("accepts reasonable capacity", () => {
    assert.ok(isValidCapacity(82500));
  });
  it("rejects zero", () => {
    assert.ok(!isValidCapacity(0));
  });
  it("rejects negative", () => {
    assert.ok(!isValidCapacity(-100));
  });
  it("rejects impossibly large", () => {
    assert.ok(!isValidCapacity(500000));
  });
  it("rejects null", () => {
    assert.ok(!isValidCapacity(null));
  });
  it("accepts boundary (200000)", () => {
    assert.ok(isValidCapacity(200000));
  });
});

/* ---------- uniqueStrings ---------- */

describe("uniqueStrings", () => {
  it("deduplicates case-insensitively", () => {
    const result = uniqueStrings(["MetLife", "metlife", "METLIFE"]);
    assert.equal(result.length, 1);
    assert.equal(result[0], "MetLife"); // keeps first form
  });
  it("filters nulls and empty strings", () => {
    const result = uniqueStrings([null, "", undefined, "Real"]);
    assert.deepEqual(result, ["Real"]);
  });
});

/* ---------- distanceMeters ---------- */

describe("distanceMeters", () => {
  it("returns 0 for same point", () => {
    const d = distanceMeters({ latitude: 40, longitude: -74 }, { latitude: 40, longitude: -74 });
    assert.equal(d, 0);
  });
  it("returns ~111 km for 1 degree latitude", () => {
    const d = distanceMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 });
    assert.ok(d > 110_000 && d < 112_000, `Expected ~111km, got ${d}`);
  });
});

/* ---------- mergeVenueSources ---------- */

describe("mergeVenueSources", () => {
  const baseFixture: FixtureVenueInput = {
    fixtureId: "1",
    competitionCode: "WC",
    kickoffAt: "2026-06-14T18:00:00Z",
    venueName: "New York New Jersey Stadium",
    city: "East Rutherford",
    countryCode: "US",
  };

  it("picks highest-confidence name (seed over fixture)", () => {
    const result = mergeVenueSources({
      fixture: baseFixture,
      osm: null,
      zyla: null,
      wikidata: null,
      seed: { canonicalName: "MetLife Stadium", city: "East Rutherford", countryCode: "US", aliases: [] },
    });
    assert.equal(result.canonicalName, "MetLife Stadium");
  });

  it("prefers OSM coordinates (0.98) over seed (0.95)", () => {
    const osm: OsmVenue = {
      osmType: "way", osmId: 123, name: "MetLife", officialName: null,
      latitude: 40.8128, longitude: -74.0742, capacity: null, openingYear: null,
      surface: null, address: null, boundaryGeojson: null, gates: [], wikidataId: null,
    };
    const result = mergeVenueSources({
      fixture: baseFixture,
      osm,
      zyla: null,
      wikidata: null,
      seed: { latitude: 40.81, longitude: -74.07 },
    });
    assert.equal(result.latitude, 40.8128);
    assert.equal(result.provenance.latitude?.source, "openstreetmap");
  });

  it("validates coordinates — rejects out-of-bounds", () => {
    const osm: OsmVenue = {
      osmType: "way", osmId: 123, name: "Test", officialName: null,
      latitude: 999, longitude: -999, capacity: null, openingYear: null,
      surface: null, address: null, boundaryGeojson: null, gates: [], wikidataId: null,
    };
    const result = mergeVenueSources({
      fixture: baseFixture,
      osm,
      zyla: null,
      wikidata: null,
    });
    assert.equal(result.latitude, null);
    assert.equal(result.longitude, null);
  });

  it("validates capacity — rejects zero and negative", () => {
    const zyla: ZylaVenue = { name: "Test", city: null, country: null, capacity: 0, latitude: null, longitude: null };
    const result = mergeVenueSources({
      fixture: baseFixture,
      osm: null,
      zyla,
      wikidata: null,
    });
    assert.equal(result.capacity, null);
  });

  it("does not merge zyla.country into countryCode", () => {
    const zyla: ZylaVenue = { name: "Test", city: "Paris", country: "France", capacity: 80000, latitude: 48.9, longitude: 2.3 };
    const fixture: FixtureVenueInput = { ...baseFixture, countryCode: null };
    const result = mergeVenueSources({
      fixture,
      osm: null,
      zyla,
      wikidata: null,
    });
    // countryCode should NOT be "France" — that's a name, not a code
    assert.notEqual(result.countryCode, "France");
  });

  it("does not include 'Unknown venue' in aliases", () => {
    const fixture: FixtureVenueInput = { ...baseFixture, venueName: null };
    const result = mergeVenueSources({
      fixture,
      osm: null,
      zyla: null,
      wikidata: null,
    });
    assert.ok(!result.aliases.includes("Unknown venue"));
  });

  it("address merge rejects lone comma artifacts", () => {
    const zyla: ZylaVenue = { name: "Test", city: null, country: null, capacity: null, latitude: null, longitude: null };
    const result = mergeVenueSources({
      fixture: { ...baseFixture, city: null },
      osm: null,
      zyla,
      wikidata: null,
    });
    // Should not get "," as address
    assert.notEqual(result.address, ",");
  });

  it("marks enrichmentStatus 'pending' when no sources available", () => {
    const result = mergeVenueSources({
      fixture: baseFixture,
      osm: null,
      zyla: null,
      wikidata: null,
    });
    assert.equal(result.enrichmentStatus, "pending");
  });

  it("marks enrichmentStatus 'complete' with full data", () => {
    const osm: OsmVenue = {
      osmType: "way", osmId: 1, name: "MetLife Stadium", officialName: null,
      latitude: 40.8128, longitude: -74.0742, capacity: 82500, openingYear: 2010,
      surface: "grass", address: "1 MetLife Stadium Drive", boundaryGeojson: null,
      gates: [], wikidataId: null,
    };
    const result = mergeVenueSources({
      fixture: baseFixture,
      osm,
      zyla: null,
      wikidata: null,
    });
    assert.equal(result.enrichmentStatus, "complete");
  });
});

/* ---------- selectFocusedFixture ---------- */

describe("selectFocusedFixture", () => {
  const now = new Date("2026-06-14T19:00:00Z");

  it("picks live match over upcoming", () => {
    const fixtures: FocusFixture[] = [
      { id: 1, status: "IN_PLAY", kickoffAt: "2026-06-14T18:00:00Z", stage: "GROUP_STAGE" },
      { id: 2, status: "SCHEDULED", kickoffAt: "2026-06-14T20:00:00Z", stage: "GROUP_STAGE" },
    ];
    const result = selectFocusedFixture(fixtures, now);
    assert.equal(result?.id, 1);
  });

  it("picks highest-stage live match", () => {
    const fixtures: FocusFixture[] = [
      { id: 1, status: "LIVE", kickoffAt: "2026-06-14T18:00:00Z", stage: "GROUP_STAGE" },
      { id: 2, status: "LIVE", kickoffAt: "2026-06-14T18:30:00Z", stage: "SEMI_FINALS" },
    ];
    const result = selectFocusedFixture(fixtures, now);
    assert.equal(result?.id, 2);
  });

  it("picks nearest upcoming when no live", () => {
    const fixtures: FocusFixture[] = [
      { id: 1, status: "SCHEDULED", kickoffAt: "2026-06-14T21:00:00Z" },
      { id: 2, status: "SCHEDULED", kickoffAt: "2026-06-14T20:00:00Z" },
    ];
    const result = selectFocusedFixture(fixtures, now);
    assert.equal(result?.id, 2);
  });

  it("falls back to recently finished within grace window", () => {
    const fixtures: FocusFixture[] = [
      { id: 1, status: "FINISHED", kickoffAt: "2026-06-14T17:00:00Z" },
    ];
    const result = selectFocusedFixture(fixtures, now, 3 * 60 * 60 * 1000);
    assert.equal(result?.id, 1);
  });

  it("returns most recent finished as ultimate fallback", () => {
    const fixtures: FocusFixture[] = [
      { id: 1, status: "FINISHED", kickoffAt: "2026-06-10T18:00:00Z" },
      { id: 2, status: "FINISHED", kickoffAt: "2026-06-12T18:00:00Z" },
    ];
    const result = selectFocusedFixture(fixtures, now, 0);
    assert.equal(result?.id, 2);
  });

  it("returns null for empty array", () => {
    assert.equal(selectFocusedFixture([], now), null);
  });

  it("handles stale status (not live, not finished, but in past)", () => {
    const fixtures: FocusFixture[] = [
      { id: 1, status: "POSTPONED", kickoffAt: "2026-06-14T16:00:00Z" },
    ];
    // Postponed is not FINISHED, not LIVE, and kickoffAt is in the past
    // so it doesn't match upcoming (>now) or recently finished
    // Falls through to the most-recent-finished fallback which won't match either
    const result = selectFocusedFixture(fixtures, now);
    assert.equal(result, null);
  });
});

/* ---------- importanceScore ---------- */

describe("importanceScore", () => {
  it("scores FINAL as 100", () => {
    assert.equal(importanceScore({ id: 1, status: "LIVE", kickoffAt: "", stage: "FINAL" }), 100);
  });
  it("defaults unknown stage to 40", () => {
    assert.equal(importanceScore({ id: 1, status: "LIVE", kickoffAt: "", stage: "UNKNOWN_ROUND" }), 40);
  });
  it("handles null stage", () => {
    assert.equal(importanceScore({ id: 1, status: "LIVE", kickoffAt: "", stage: null }), 40);
  });
});
