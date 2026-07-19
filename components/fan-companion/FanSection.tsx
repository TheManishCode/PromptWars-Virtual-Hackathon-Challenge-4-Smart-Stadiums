"use client";

import { useStore } from "@/lib/store";
import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { FanChatPanel } from "./FanChatPanel";
import { StadiumMap, requestWheelchairRoute } from "@/components/navigation/StadiumMap";
import { ZONE_LIST, zoneName } from "@/lib/helpers";
import { ZONE_COLORS } from "@/lib/bowl";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { STADIUM_KB, occupancyStatus, estimateConcessionWaitMinutes } from "@/lib/logic.js";

interface Gate {
  id: string;
  name: string;
  location: string;
  accessible: boolean;
  notes: string;
}

function AccessibilityPanel() {
  return (
    <div className="console flex h-full flex-col p-6">
      <span className="agent-tag self-start">Accessibility Agent</span>
      <h3 className="display mt-3 text-2xl">Accessible entry &amp; seating</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Every gate&apos;s step-free status at a glance, and one tap into a
        wheelchair-accessible route.
      </p>
      <ul aria-label="Gate accessibility status" className="m-0 mt-4 list-none space-y-2 p-0">
        {(STADIUM_KB.gates as Gate[]).map((gate) => (
          <li key={gate.id} className="flex items-center gap-3 text-[13.5px]">
            <i
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 shrink-0"
              style={{ background: gate.accessible ? "var(--z-normal)" : "var(--z-low)" }}
            />
            <span className="flex-1">
              {gate.name} / {gate.location}
            </span>
            <span
              className="font-mono text-[11px] uppercase tracking-wide"
              style={{ color: gate.accessible ? "var(--z-normal)" : "var(--z-low)" }}
            >
              {gate.accessible ? "Step-free" : "Stairs only"}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded border border-line-soft bg-surface-2/70 px-3 py-2 text-[13px] leading-relaxed text-muted">
        {STADIUM_KB.accessibility}
      </div>
      <div className="mt-auto pt-5">
        <button className="btn btn-ghost" type="button" onClick={requestWheelchairRoute}>
          Plan a wheelchair-accessible route
        </button>
      </div>
    </div>
  );
}

function VendorPanel() {
  const occupancy = useStore((s) => s.occupancy);
  return (
    <div className="console flex h-full flex-col p-6">
      <span className="agent-tag self-start">Vendor Intelligence Agent</span>
      <h3 className="display mt-3 text-2xl">Food &amp; drink wait times</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Estimated concession line at each zone, from the same live occupancy
        the bowl shows.
      </p>
      <ul aria-label="Estimated concession wait by zone" className="m-0 mt-4 list-none space-y-2 p-0">
        {ZONE_LIST.map((z) => {
          const pct = occupancy[z.id];
          const status = occupancyStatus(pct);
          const waitMin = estimateConcessionWaitMinutes(pct);
          const color = ZONE_COLORS[status.level];
          return (
            <li key={z.id} className="flex items-center gap-3 text-[13.5px]">
              <i
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 shrink-0 transition-colors duration-1000"
                style={{ background: color }}
              />
              <span className="flex-1">{zoneName(z.id)}</span>
              <span className="font-mono text-[13px]">{waitMin} min</span>
              <span className="w-24 text-right font-mono text-[11px] uppercase tracking-wide" style={{ color }}>
                {status.label}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function FanSection() {
  return (
    <section id="fan" aria-label="Fan companion" className="relative">
      <div className="mx-auto max-w-[1800px] px-4 py-24 sm:px-6 md:py-32">
        <KineticHeading lines={["Ask the", "Stadium"]} className="text-5xl sm:text-6xl lg:text-7xl" />
        <Reveal>
          <p className="mt-5 max-w-[52ch] text-[14.5px] leading-relaxed text-muted">
            Ask anything about the venue in your own language. It knows where
            the crowds are right now, and it will route you around them.
          </p>
        </Reveal>

        <Reveal>
          <RevealItem className="mt-12">
            <StadiumMap />
          </RevealItem>
        </Reveal>

        <Reveal stagger className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <RevealItem className="lg:row-span-2">
            <FanChatPanel />
          </RevealItem>
          <RevealItem>
            <AccessibilityPanel />
          </RevealItem>
          <RevealItem className="lg:col-span-2">
            <VendorPanel />
          </RevealItem>
        </Reveal>
      </div>
    </section>
  );
}
