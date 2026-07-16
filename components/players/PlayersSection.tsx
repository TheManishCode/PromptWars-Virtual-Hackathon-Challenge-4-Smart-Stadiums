"use client";

import { useRef } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { Tilt } from "@/components/ui/Tilt";
import { useReducedMotion } from "@/hooks/useMediaFlags";
import { PlayerSvg1, PlayerSvg2, PlayerSvg3, PlayerSvg4 } from "@/components/svg/decorative";

const PLAYERS = [
  { Svg: PlayerSvg1, bg: "var(--g-a)", title: "The Playmaker", sub: "Icon · No. 10", delay: undefined },
  { Svg: PlayerSvg2, bg: "var(--g-b)", title: "The Captain", sub: "Icon · No. 7", delay: 1 as const },
  { Svg: PlayerSvg3, bg: "var(--g-c)", title: "The Finisher", sub: "Icon · No. 10", delay: 2 as const },
  { Svg: PlayerSvg4, bg: "var(--g-d)", title: "The Icon", sub: "Icon · No. 9", delay: 3 as const },
];

export function PlayersSection() {
  const trackRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const scrollBy = (left: number) =>
    trackRef.current?.scrollBy({ left, behavior: reducedMotion ? "auto" : "smooth" });

  return (
    <section className="inner players-wrap" id="players" aria-label="Iconic players">
      <div className="players-head">
        <Reveal as="h2" className="sec-head">
          Iconic
          <br />
          <span className="tone">Players</span>
        </Reveal>
        <Reveal className="car-btns" delay={1}>
          <button className="car-btn" aria-label="Previous players" onClick={() => scrollBy(-380)}>
            ‹
          </button>
          <button className="car-btn primary" aria-label="Next players" onClick={() => scrollBy(380)}>
            ›
          </button>
        </Reveal>
      </div>

      <div className="players-track" ref={trackRef} tabIndex={0} aria-label="Player cards, scroll horizontally">
        {PLAYERS.map(({ Svg, bg, title, sub, delay }) => (
          <Tilt key={title} className="player-card" delay={delay}>
            <div className="player-body" style={{ background: bg }}>
              <div className="player-figure">
                <Svg />
              </div>
              <p className="player-title">{title}</p>
              <p className="player-sub">{sub}</p>
            </div>
          </Tilt>
        ))}
      </div>
    </section>
  );
}
