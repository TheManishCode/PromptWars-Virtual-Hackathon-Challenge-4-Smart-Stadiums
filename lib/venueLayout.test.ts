import test from "node:test";
import assert from "node:assert/strict";
import { layoutZonePositions, zoneLabel } from "./venueLayout";
import { VENUE_FOOTPRINT_METERS } from "./constants";

const CENTER = { lat: 51.5549, lng: -0.1084 };
const METERS_PER_DEGREE_LAT = 111320;

test("layoutZonePositions returns a position for every route node", () => {
  const positions = layoutZonePositions(CENTER);
  // The graph has gates, concourses and sections — at least the 8 bowl zones.
  assert.ok(Object.keys(positions).length >= 8);
  for (const p of Object.values(positions)) {
    assert.ok(Number.isFinite(p.lat) && Number.isFinite(p.lng));
  }
});

test("layout spans roughly the configured footprint and stays centered", () => {
  const positions = layoutZonePositions(CENTER);
  const lats = Object.values(positions).map((p) => p.lat);
  const lngs = Object.values(positions).map((p) => p.lng);

  const latSpanMeters = (Math.max(...lats) - Math.min(...lats)) * METERS_PER_DEGREE_LAT;
  assert.ok(latSpanMeters <= VENUE_FOOTPRINT_METERS + 1, `lat span ${latSpanMeters}m exceeds footprint`);
  assert.ok(latSpanMeters > 0, "graph collapsed to a point");

  // Every point stays near the center (within ~one footprint).
  for (const lat of lats) {
    assert.ok(Math.abs(lat - CENTER.lat) * METERS_PER_DEGREE_LAT <= VENUE_FOOTPRINT_METERS);
  }
  const metersPerDegLng = METERS_PER_DEGREE_LAT * Math.cos((CENTER.lat * Math.PI) / 180);
  for (const lng of lngs) {
    assert.ok(Math.abs(lng - CENTER.lng) * metersPerDegLng <= VENUE_FOOTPRINT_METERS);
  }
});

test("layout adapts longitude scale to latitude (northern venue is narrower in degrees)", () => {
  const equator = layoutZonePositions({ lat: 0, lng: 0 });
  const north = layoutZonePositions({ lat: 60, lng: 0 });
  const spanLng = (m: Record<string, { lng: number }>) => {
    const v = Object.values(m).map((p) => p.lng);
    return Math.max(...v) - Math.min(...v);
  };
  // Same meters ⇒ more degrees of longitude at 60°N than at the equator.
  assert.ok(spanLng(north) > spanLng(equator));
});

test("zoneLabel maps ids to labels and falls back to the id", () => {
  assert.equal(zoneLabel("gate-a"), "Gate A");
  assert.equal(zoneLabel("not-a-zone"), "not-a-zone");
});
