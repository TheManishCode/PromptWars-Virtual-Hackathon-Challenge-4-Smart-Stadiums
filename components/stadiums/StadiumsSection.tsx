"use client";

import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
import { Tilt } from "@/components/ui/Tilt";
import { DiscA, DiscB, DiscC, DiscD } from "@/components/svg/decorative";

const STADIUMS = [
  {
    zone: "gate-a",
    title: "Gate A · North Plaza",
    Disc: DiscA,
    delay: 1 as const,
    desc: "Step-free and nearest to accessible parking — the calm way in from the North plaza transit hub.",
  },
  {
    zone: "gate-b",
    title: "Gate B · East Concourse",
    Disc: DiscB,
    delay: 2 as const,
    desc: "The family and sensory-friendly lane, beside the East concourse sensory room.",
  },
  {
    zone: "gate-c",
    title: "Gate C · South Plaza",
    Disc: DiscC,
    delay: 1 as const,
    desc: "Primary gate for Sections 100–120 — the busiest door on match day. Watch the live badge.",
  },
  {
    zone: "gate-d",
    title: "Gate D · West Concourse",
    Disc: DiscD,
    delay: 2 as const,
    desc: "Stairs only — wheelchair users are routed to Gate C. The assistant reroutes automatically.",
  },
];

export function StadiumsSection() {
  const occupancy = useStore((s) => s.occupancy);

  return (
    <section className="inner" id="stadiums" aria-label="Discover stadiums">
      <div className="stadium-grid">
        <Reveal>
          <h2 className="sec-head">
            Discover
            <br />
            <span className="tone">Stadiums</span>
          </h2>
        </Reveal>

        {STADIUMS.map(({ zone, title, Disc, delay, desc }) => (
          <Reveal key={zone} className="stadium-item" delay={delay}>
            <h3>{title}</h3>
            <span className="disc-wrap">
              <Tilt as="span" reveal={false} className="disc">
                <Disc />
              </Tilt>
              <span className="disc-pct i18n-skip" data-zone={zone}>
                {occupancy[zone]}%
              </span>
            </span>
            <p className="desc">{desc}</p>
          </Reveal>
        ))}

        <Reveal className="explore-more" delay={3}>
          <p>
            Explore More
            <br />
            Stadiums
          </p>
          <a className="circle-arrow" href="#pulse" aria-label="Open the live stadium pulse">
            ›
          </a>
        </Reveal>
      </div>
    </section>
  );
}
