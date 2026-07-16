"use client";

import { useStore } from "@/lib/store";
import { useReducedMotion } from "@/hooks/useMediaFlags";
import { zoneName } from "@/lib/helpers";
import { BOWL, BOWL_ORDER, BOWL_SHORT, ZONE_COLORS, bowlPoint, bowlSegmentPath, segmentAngles } from "@/lib/bowl";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { occupancyStatus } from "@/lib/logic.js";

/* SVG bowl — exact port of the original DOM bowl. Serves as the
   no-WebGL fallback for the Three.js bowl scene. */
export function BowlSvg() {
  const occupancy = useStore((s) => s.occupancy);
  const reducedMotion = useReducedMotion();

  return (
    <svg viewBox="0 0 640 400">
      <defs>
        <linearGradient id="pitchgrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#155C39" />
          <stop offset="1" stopColor="#0E4A2C" />
        </linearGradient>
      </defs>
      <g>
        {BOWL_ORDER.map((zoneId, i) => {
          const { a1, a2, mid } = segmentAngles(i);
          const value = occupancy[zoneId];
          const status = occupancyStatus(value);
          const color = ZONE_COLORS[status.level];
          const rxM = (BOWL.rxO + BOWL.rxI) / 2;
          const ryM = (BOWL.ryO + BOWL.ryI) / 2;
          const pm = bowlPoint(rxM, ryM, mid);
          return (
            <g key={zoneId}>
              <path
                d={bowlSegmentPath(a1, a2)}
                className={"zone-seg" + (status.level === "critical" ? " critical" : "")}
                stroke="rgba(16,21,30,0.9)"
                strokeWidth="2"
                style={{ fill: color }}
              >
                <title>
                  {zoneName(zoneId)} — {value}% ({status.label})
                </title>
              </path>
              <text className="seg-label" x={pm[0].toFixed(1)} y={(pm[1] - 4).toFixed(1)}>
                {BOWL_SHORT[zoneId]}
              </text>
              <text className="seg-pct" x={pm[0].toFixed(1)} y={(pm[1] + 13).toFixed(1)}>
                {value}%
              </text>
            </g>
          );
        })}
      </g>
      <g>
        <rect x="225" y="140" width="190" height="120" rx="8" fill="url(#pitchgrad)" stroke="rgba(255,255,255,0.5)" strokeWidth="1.4" />
        <rect x="245" y="140" width="30" height="120" fill="rgba(255,255,255,0.028)" />
        <rect x="305" y="140" width="30" height="120" fill="rgba(255,255,255,0.028)" />
        <rect x="365" y="140" width="30" height="120" fill="rgba(255,255,255,0.028)" />
        <line x1="320" y1="140" x2="320" y2="260" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
        <circle cx="320" cy="200" r="21" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
        <rect x="225" y="170" width="26" height="60" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.1" />
        <rect x="389" y="170" width="26" height="60" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.1" />
        <circle r="4.5" fill="#FFFFFF" stroke="#0E3B26" strokeWidth="1">
          {/* No motion under prefers-reduced-motion: the SMIL loop is simply not rendered. */}
          {!reducedMotion && (
            <animateMotion
              dur="13s"
              repeatCount="indefinite"
              path="M320,200 C270,168 250,225 292,238 C340,252 396,232 388,196 C380,162 330,158 320,200 Z"
            />
          )}
        </circle>
      </g>
    </svg>
  );
}
