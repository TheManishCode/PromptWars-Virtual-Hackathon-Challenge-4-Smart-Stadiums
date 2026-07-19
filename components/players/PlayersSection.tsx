"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Reveal } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { useReducedMotion } from "@/hooks/useMediaFlags";

/* Real collector-card artwork (408×612 PNGs with transparent backgrounds —
   the figure breaks out of the card frame inside the image itself). */
const PLAYERS = [
  { img: "/assets/players/cristiano-ronaldo.png", name: "Cristiano Ronaldo", sub: "Portugal / No. 7" },
  { img: "/assets/players/lionel-messi.png", name: "Lionel Messi", sub: "Argentina / No. 10" },
  { img: "/assets/players/kylian-mbappe.png", name: "Kylian Mbappé", sub: "France / No. 10" },
  { img: "/assets/players/erling-haaland.png", name: "Erling Haaland", sub: "Norway / No. 9" },
  { img: "/assets/players/mohamed-salah.png", name: "Mohamed Salah", sub: "Egypt / No. 11" },
  { img: "/assets/players/vinicius-jr.png", name: "Vinícius Júnior", sub: "Brazil / No. 7" },
];

export function PlayersSection() {
  const trackRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const [active, setActive] = useState(0);

  const scrollBy = (left: number) =>
    trackRef.current?.scrollBy({ left, behavior: reducedMotion ? "auto" : "smooth" });

  // Whichever card is most visible in the track scales up while its
  // neighbors recede — low-frequency IO, not per-frame scroll math.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.querySelectorAll<HTMLElement>("[data-card]"));
    if (!cards.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.intersectionRatio > 0.7) {
            setActive(Number((entry.target as HTMLElement).dataset.card));
          }
        });
      },
      { root: track, threshold: [0.7] }
    );
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, []);

  return (
    <section id="players" aria-label="Iconic players" className="relative overflow-hidden">
      <div className="mx-auto max-w-[1400px] px-4 py-24 sm:px-6 md:py-32">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <KineticHeading lines={["The ones", "They came for"]} className="text-5xl sm:text-6xl lg:text-7xl" />
          <Reveal className="flex gap-2">
            <button className="btn btn-ghost !px-4" aria-label="Previous players" onClick={() => scrollBy(-380)}>
              &lsaquo;
            </button>
            <button className="btn btn-volt !px-4" aria-label="Next players" onClick={() => scrollBy(380)}>
              &rsaquo;
            </button>
          </Reveal>
        </div>
      </div>

      <div
        ref={trackRef}
        tabIndex={0}
        aria-label="Player cards, scroll horizontally"
        className="flex snap-x snap-mandatory gap-6 overflow-x-auto px-[max(1rem,calc((100vw-1400px)/2+1rem))] pb-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {PLAYERS.map(({ img, name, sub }, i) => (
          <figure
            key={name}
            data-card={i}
            className={
              "m-0 w-[260px] shrink-0 snap-center transition-[transform,opacity] duration-500 sm:w-[300px] " +
              (reducedMotion
                ? ""
                : active === i
                  ? "scale-100 opacity-100"
                  : "scale-[0.92] opacity-60")
            }
          >
            <Image
              src={img}
              alt={`${name} collector card`}
              width={408}
              height={612}
              className="h-auto w-full"
            />
            <figcaption className="mt-3">
              <p className="display m-0 text-xl">{name}</p>
              <p className="m-0 mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                {sub}
              </p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
