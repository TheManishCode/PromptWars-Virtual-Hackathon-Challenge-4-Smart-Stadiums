"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Reveal } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { useReducedMotion } from "@/hooks/useMediaFlags";
import { fetchContentItems, type ContentItem } from "@/lib/client/content";

export function PlayersSection() {
  const trackRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  const [players, setPlayers] = useState<ContentItem[]>([]);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchContentItems("player")
      .then((items) => {
        if (!cancelled) setPlayers(items);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
  }, [players]);

  return (
    <section id="players" aria-label="Iconic players" className="relative overflow-hidden">
      <div className="mx-auto max-w-[1800px] px-4 py-24 sm:px-6 md:py-32">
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
        {loadError && (
          <p className="mt-2 text-[13px] text-z-elevated" role="status">
            Player cards couldn&apos;t be loaded right now — the content API didn&apos;t respond. Try refreshing shortly.
          </p>
        )}
      </div>

      <div
        ref={trackRef}
        tabIndex={0}
        aria-label="Player cards, scroll horizontally"
        className="flex snap-x snap-mandatory gap-6 overflow-x-auto px-[max(1rem,calc((100vw-1800px)/2+1rem))] pb-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {players.map(({ id, title, subtitle, imageUrl }, i) => (
          <figure
            key={id}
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
            {imageUrl && (
              <Image
                src={imageUrl}
                alt={`${title} collector card`}
                width={408}
                height={612}
                unoptimized
                className="h-auto w-full"
              />
            )}
            <figcaption className="mt-3">
              <p className="display m-0 text-xl">{title}</p>
              <p className="m-0 mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                {subtitle}
              </p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
