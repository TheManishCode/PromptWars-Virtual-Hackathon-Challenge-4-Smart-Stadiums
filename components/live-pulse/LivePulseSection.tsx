"use client";

import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
import { zoneName } from "@/lib/helpers";
import { BOWL_ORDER, ZONE_COLORS } from "@/lib/bowl";
import { BowlSvg } from "./BowlSvg";
import { BowlGL } from "@/components/three/BowlGL";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { occupancyStatus } from "@/lib/logic.js";

export function LivePulseSection() {
  const occupancy = useStore((s) => s.occupancy);

  const hot: string[] = [];
  const rows = BOWL_ORDER.map((zoneId) => {
    const value = occupancy[zoneId];
    const status = occupancyStatus(value);
    if (status.level === "elevated" || status.level === "critical") {
      hot.push(zoneName(zoneId) + " " + value + "%");
    }
    return { zoneId, value, status };
  });

  const bowlAria =
    "Stadium bowl diagram. " +
    BOWL_ORDER.map((id) => zoneName(id) + " " + occupancy[id] + " percent").join(", ") +
    ".";

  return (
    <section className="inner pulse-wrap" id="pulse" aria-label="Live stadium pulse">
      <Reveal as="h2" className="sec-head">
        Live
        <br />
        <span className="tone">Pulse</span>
      </Reveal>
      <Reveal as="p" delay={1} style={{ color: "var(--gray)", maxWidth: 560, marginTop: 12, fontSize: "14.5px" }}>
        Eight zones around the bowl, coloured by live occupancy and refreshed every six seconds. The same numbers feed
        the fan assistant, so it routes people away from trouble before they walk into it.
      </Reveal>
      <Reveal as="span" className="agent-tag" delay={1}>
        Crowd Intelligence Agent
      </Reveal>

      <div className="pulse-layout">
        <Reveal className="bowl-frame i18n-skip" role="img" aria-label={bowlAria}>
          <BowlGL fallback={<BowlSvg />} />
          <div className="legend" aria-hidden="true">
            <span>
              <i style={{ background: "var(--z-low)" }} /> Light
            </span>
            <span>
              <i style={{ background: "var(--z-normal)" }} /> Moderate
            </span>
            <span>
              <i style={{ background: "var(--z-elevated)" }} /> Filling up
            </span>
            <span>
              <i style={{ background: "var(--z-critical)" }} /> At capacity
            </span>
          </div>
        </Reveal>

        <Reveal delay={1}>
          <ul className="readout" aria-label="Zone occupancy readout">
            {rows.map(({ zoneId, value, status }) => {
              const color = ZONE_COLORS[status.level];
              return (
                <li key={zoneId}>
                  <i
                    style={{
                      width: 9,
                      height: 9,
                      display: "inline-block",
                      flexShrink: 0,
                      transition: "background 1.2s",
                      background: color,
                    }}
                  />
                  <span className="rz">{zoneName(zoneId)}</span>
                  <span className="rp">{value}%</span>
                  <span className="rs" style={{ color }}>
                    {status.label}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className={"attention " + (hot.length ? "hot" : "calm")}>
            <strong className="i18n-skip">{hot.length ? "Watch" : "All clear"}</strong>
            <span className="i18n-skip">{hot.length ? hot.join(" · ") : "Every zone is flowing normally."}</span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
