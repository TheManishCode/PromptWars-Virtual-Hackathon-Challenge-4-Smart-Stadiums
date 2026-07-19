"use client";

import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { zoneName } from "@/lib/helpers";
import { BOWL_ORDER, ZONE_COLORS } from "@/lib/bowl";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { occupancyStatus } from "@/lib/logic.js";

/* The camera hangs directly above the bowl here: the colored occupancy
   halo in the 3D world IS this section's diagram. The DOM contributes a
   readout rail on the right and leaves the left open to the stadium. */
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
    "Stadium bowl occupancy. " +
    BOWL_ORDER.map((id) => zoneName(id) + " " + occupancy[id] + " percent").join(", ") +
    ".";

  return (
    <section id="pulse" aria-label="Live stadium pulse" className="relative">
      <div className="mx-auto flex min-h-[100dvh] max-w-[1800px] flex-col justify-center px-4 py-24 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-2">
          {/* Left column stays visually open — the 3D bowl below is the diagram. */}
          <div>
            <KineticHeading lines={["The bowl,", "Breathing"]} className="text-5xl sm:text-6xl lg:text-7xl" />
            <Reveal>
              <p className="mt-5 max-w-[46ch] text-[14.5px] leading-relaxed text-muted">
                Eight zones around the bowl, colored by live occupancy and
                refreshed every six seconds. You are looking at them now: the
                glowing ring in the stadium below is the live data. The same
                numbers feed the fan assistant, so it routes people away from
                trouble before they walk into it.
              </p>
            </Reveal>
            <Reveal>
              <span className="agent-tag mt-6">Crowd Intelligence Agent</span>
            </Reveal>
          </div>

          <Reveal className="lg:justify-self-end lg:w-[26rem]">
            <div className="console p-5 i18n-skip" role="img" aria-label={bowlAria}>
              <ul aria-label="Zone occupancy readout" className="m-0 list-none space-y-2 p-0">
                {rows.map(({ zoneId, value, status }) => {
                  const color = ZONE_COLORS[status.level];
                  return (
                    <li key={zoneId} className="flex items-center gap-3 text-[13.5px]">
                      <i
                        aria-hidden="true"
                        className="inline-block h-2.5 w-2.5 shrink-0 transition-colors duration-1000"
                        style={{ background: color }}
                      />
                      <span className="flex-1">{zoneName(zoneId)}</span>
                      <span className="font-mono text-[13px]">{value}%</span>
                      <span className="w-24 text-right font-mono text-[11px] uppercase tracking-wide" style={{ color }}>
                        {status.label}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line-soft pt-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted" aria-hidden="true">
                <span className="flex items-center gap-1.5"><i className="h-2 w-2" style={{ background: "var(--z-low)" }} /> Light</span>
                <span className="flex items-center gap-1.5"><i className="h-2 w-2" style={{ background: "var(--z-normal)" }} /> Moderate</span>
                <span className="flex items-center gap-1.5"><i className="h-2 w-2" style={{ background: "var(--z-elevated)" }} /> Filling up</span>
                <span className="flex items-center gap-1.5"><i className="h-2 w-2" style={{ background: "var(--z-critical)" }} /> At capacity</span>
              </div>

              <div
                className={
                  "mt-4 rounded border px-3 py-2 text-[13px] " +
                  (hot.length ? "border-z-elevated/50 text-z-elevated" : "border-line text-muted")
                }
              >
                <strong className="i18n-skip mr-2">{hot.length ? "Watch" : "All clear"}</strong>
                <span className="i18n-skip">
                  {hot.length ? hot.join(" / ") : "Every zone is flowing normally."}
                </span>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
