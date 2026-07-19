/* Bowl geometry + zone color constants shared by the SVG bowl (fallback)
   and the WebGL bowl scene — same trig as the original bowlSegmentPath. */

export const BOWL = { cx: 320, cy: 200, rxO: 296, ryO: 186, rxI: 212, ryI: 128 };
export const BOWL_ORDER = [
  "gate-a", "concourse-n", "gate-b", "section-100s",
  "gate-c", "concourse-s", "gate-d", "section-130s",
];
export const BOWL_SHORT: Record<string, string> = {
  "gate-a": "GATE A", "gate-b": "GATE B", "gate-c": "GATE C", "gate-d": "GATE D",
  "concourse-n": "N CONC", "concourse-s": "S CONC", "section-100s": "SEC 100s", "section-130s": "SEC 130s",
};
export const ZONE_COLORS: Record<string, string> = {
  low: "var(--z-low)",
  normal: "var(--z-normal)",
  elevated: "var(--z-elevated)",
  critical: "var(--z-critical)",
};

/* WebGL can't resolve CSS custom properties — keep in sync with the
   --z-* tokens in app/globals.css. */
export const ZONE_COLORS_HEX: Record<string, string> = {
  low: "#66736D",
  normal: "#37A873",
  elevated: "#E8B33C",
  critical: "#E4523F",
};

export function bowlPoint(rx: number, ry: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [BOWL.cx + rx * Math.cos(rad), BOWL.cy + ry * Math.sin(rad)];
}

export function bowlSegmentPath(a1: number, a2: number): string {
  const p1 = bowlPoint(BOWL.rxO, BOWL.ryO, a1);
  const p2 = bowlPoint(BOWL.rxO, BOWL.ryO, a2);
  const p3 = bowlPoint(BOWL.rxI, BOWL.ryI, a2);
  const p4 = bowlPoint(BOWL.rxI, BOWL.ryI, a1);
  return (
    "M" + p1[0].toFixed(1) + " " + p1[1].toFixed(1) +
    " A" + BOWL.rxO + " " + BOWL.ryO + " 0 0 1 " + p2[0].toFixed(1) + " " + p2[1].toFixed(1) +
    " L" + p3[0].toFixed(1) + " " + p3[1].toFixed(1) +
    " A" + BOWL.rxI + " " + BOWL.ryI + " 0 0 0 " + p4[0].toFixed(1) + " " + p4[1].toFixed(1) + " Z"
  );
}

/** Segment angular bounds for zone i in BOWL_ORDER (same 45° slots, 2° gaps). */
export function segmentAngles(i: number): { a1: number; a2: number; mid: number } {
  const mid = i * 45;
  return { a1: mid - 22.5 + 2, a2: mid + 22.5 - 2, mid };
}
