import test from "node:test";
import assert from "node:assert/strict";
import { BOWL, BOWL_ORDER, BOWL_SHORT, ZONE_COLORS, ZONE_COLORS_HEX, bowlPoint, bowlSegmentPath, segmentAngles } from "./bowl";

test("every bowl zone has a short label and both color styles cover all levels", () => {
  for (const id of BOWL_ORDER) assert.ok(BOWL_SHORT[id], `missing short label for ${id}`);
  for (const level of ["low", "normal", "elevated", "critical"] as const) {
    assert.ok(ZONE_COLORS[level].startsWith("var(--z-"));
    assert.match(ZONE_COLORS_HEX[level], /^#[0-9A-Fa-f]{6}$/);
  }
});

test("bowlPoint: 0° is straight up from center, 90° is right of center", () => {
  const top = bowlPoint(BOWL.rxO, BOWL.ryO, 0);
  assert.ok(Math.abs(top[0] - BOWL.cx) < 1e-9);
  assert.ok(top[1] < BOWL.cy);

  const right = bowlPoint(BOWL.rxO, BOWL.ryO, 90);
  assert.ok(right[0] > BOWL.cx);
  assert.ok(Math.abs(right[1] - BOWL.cy) < 1e-9);
});

test("segmentAngles: eight 45° slots with 2° gaps, no overlap between neighbours", () => {
  for (let i = 0; i < BOWL_ORDER.length; i++) {
    const { a1, a2, mid } = segmentAngles(i);
    assert.equal(mid, i * 45);
    assert.ok(a1 < a2);
    assert.ok(Math.abs(a2 - a1 - 41) < 1e-9); // 45 minus 2° gap each side
    if (i > 0) {
      const prev = segmentAngles(i - 1);
      assert.ok(prev.a2 < a1, `segments ${i - 1} and ${i} overlap`);
    }
  }
});

test("bowlSegmentPath produces a closed SVG path with two elliptical arcs", () => {
  const d = bowlSegmentPath(-20.5, 20.5);
  assert.match(d, /^M[\d.-]+ [\d.-]+ A/);
  assert.equal((d.match(/A/g) || []).length, 2);
  assert.ok(d.trim().endsWith("Z"));
});
