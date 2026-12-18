"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { TiltCard } from "@/components/ui/TiltCard";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { fetchContentItems, type ContentItem } from "@/lib/client/content";

export function TeamsSection() {
  const [teams, setTeams] = useState<ContentItem[]>([]);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchContentItems("team")
      .then((items) => {
        if (!cancelled) setTeams(items);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section id="teams" aria-label="Top teams" className="relative">
      <div className="mx-auto max-w-[1800px] px-4 py-24 sm:px-6 md:py-32">
        <KineticHeading lines={["Banners of", "The tournament"]} className="text-5xl sm:text-6xl lg:text-7xl" />
        <Reveal>
          <p className="mt-5 max-w-[52ch] text-[14.5px] leading-relaxed text-muted">
            The clubs whose stars carry this tournament. Follow their banners
            through the group stage and onto Meridian Field.
          </p>
        </Reveal>
        {loadError && (
          <p className="mt-2 text-[13px] text-z-elevated" role="status">
            Team banners couldn&apos;t be loaded right now — the content API didn&apos;t respond. Try refreshing shortly.
          </p>
        )}

        <Reveal stagger className="mt-12 grid grid-cols-2 gap-5 md:grid-cols-4">
          {teams.map(({ id, title, subtitle, imageUrl }) => (
            <RevealItem key={id}>
              <TiltCard className="group">
                {imageUrl && (
                  <Image
                    src={imageUrl}
                    alt={`${title} club banner`}
                    width={408}
                    height={612}
                    unoptimized
                    className="h-auto w-full transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                )}
                <p className="display m-0 mt-3 text-lg">{title}</p>
                <p className="m-0 mt-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                  {subtitle}
                </p>
              </TiltCard>
            </RevealItem>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
