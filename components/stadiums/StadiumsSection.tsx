"use client";

import { useStore } from "@/lib/store";
import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { CountUp } from "@/components/ui/CountUp";

const GATES = [
  {
    zone: "gate-a",
    title: "Gate A",
    sub: "North Plaza",
    desc: "Step-free and nearest to accessible parking. The calm way in from the North plaza transit hub.",
  },
  {
    zone: "gate-b",
    title: "Gate B",
    sub: "East Concourse",
    desc: "The family and sensory-friendly lane, beside the East concourse sensory room.",
  },
  {
    zone: "gate-c",
    title: "Gate C",
    sub: "South Plaza",
    desc: "Primary gate for Sections 100 to 120, the busiest door on match day. Watch the live badge.",
  },
  {
    zone: "gate-d",
    title: "Gate D",
    sub: "West Concourse",
    desc: "Stairs only. Wheelchair users are routed to Gate C, and the assistant reroutes automatically.",
  },
];

export function StadiumsSection() {
  const occupancy = useStore((s) => s.occupancy);

  return (
    <section id="gates" aria-label="Stadium gates" className="relative">
      <div className="mx-auto max-w-[1800px] px-4 py-24 sm:px-6 md:py-32">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:pr-8">
            <KineticHeading lines={["Four", "Ways in"]} className="text-5xl sm:text-6xl lg:text-7xl" />
            <Reveal>
              <p className="mt-5 max-w-[38ch] text-[14.5px] leading-relaxed text-muted">
                Every gate reports live entry load. Pick the quiet door before
                you reach the plaza.
              </p>
            </Reveal>
          </div>

          <Reveal stagger className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
            {GATES.map(({ zone, title, sub, desc }) => (
              <RevealItem key={zone}>
                <div className="blade console flex h-full flex-col p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="display text-3xl">{title}</h3>
                      <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                        {sub}
                      </p>
                    </div>
                    <span className="display text-4xl text-volt" data-zone={zone}>
                      <CountUp value={occupancy[zone]} suffix="%" />
                    </span>
                  </div>
                  <p className="mt-4 text-[13.5px] leading-relaxed text-muted">{desc}</p>
                </div>
              </RevealItem>
            ))}
          </Reveal>
        </div>
      </div>
    </section>
  );
}
