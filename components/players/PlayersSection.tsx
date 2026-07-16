"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { Reveal } from "@/components/ui/Reveal";
import { Tilt } from "@/components/ui/Tilt";
import { useReducedMotion } from "@/hooks/useMediaFlags";

/* Real collector-card artwork (408×612 PNGs with transparent
   backgrounds — the figure breaks out of the card frame inside the
   image itself, so the card is just the image plus a caption). */
const PLAYERS = [
  { img: "/assets/players/cristiano-ronaldo.png", name: "Cristiano Ronaldo", sub: "Portugal · No. 7" },
  { img: "/assets/players/lionel-messi.png", name: "Lionel Messi", sub: "Argentina · No. 10" },
  { img: "/assets/players/kylian-mbappe.png", name: "Kylian Mbappé", sub: "France · No. 10" },
  { img: "/assets/players/erling-haaland.png", name: "Erling Haaland", sub: "Norway · No. 9" },
  { img: "/assets/players/mohamed-salah.png", name: "Mohamed Salah", sub: "Egypt · No. 11" },
  { img: "/assets/players/vinicius-jr.png", name: "Vinícius Júnior", sub: "Brazil · No. 7" },
];

const DELAYS = [undefined, 1, 2, 3] as const;

export function PlayersSection() {
  const trackRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const scrollBy = (left: number) =>
    trackRef.current?.scrollBy({ left, behavior: reducedMotion ? "auto" : "smooth" });

  // Marks whichever card is most centered in the track as "is-active" so it
  // scales up while its neighbors recede — gives next/previous a sense of
  // motion beyond the raw scroll.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.querySelectorAll<HTMLElement>(".player-card"));
    if (!cards.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle("is-active", entry.intersectionRatio > 0.6);
        });
      },
      { root: track, threshold: [0, 0.6, 1] }
    );
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, []);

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
        {PLAYERS.map(({ img, name, sub }, i) => (
          <Tilt key={name} className="player-card" delay={DELAYS[i % DELAYS.length]}>
            <Image className="player-img" src={img} alt={`${name} collector card`} width={408} height={612} />
            <p className="player-title">{name}</p>
            <p className="player-sub">{sub}</p>
          </Tilt>
        ))}
      </div>
    </section>
  );
}
