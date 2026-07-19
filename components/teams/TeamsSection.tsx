"use client";

import Image from "next/image";
import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { TiltCard } from "@/components/ui/TiltCard";
import { KineticHeading } from "@/components/ui/KineticHeading";

/* Club banner artwork (408×612 PNGs) — each banner is a complete poster,
   so the card is the image plus a caption. */
const TEAMS = [
  { img: "/assets/teams/real-madrid.png", name: "Real Madrid", country: "Spain" },
  { img: "/assets/teams/barcelona.png", name: "FC Barcelona", country: "Spain" },
  { img: "/assets/teams/man-city.png", name: "Manchester City", country: "England" },
  { img: "/assets/teams/liverpool.png", name: "Liverpool FC", country: "England" },
  { img: "/assets/teams/bayern-munich.png", name: "Bayern Munich", country: "Germany" },
  { img: "/assets/teams/psg.png", name: "Paris Saint-Germain", country: "France" },
  { img: "/assets/teams/man-united.png", name: "Manchester United", country: "England" },
  { img: "/assets/teams/arsenal.png", name: "Arsenal", country: "England" },
];

export function TeamsSection() {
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

        <Reveal stagger className="mt-12 grid grid-cols-2 gap-5 md:grid-cols-4">
          {TEAMS.map(({ img, name, country }) => (
            <RevealItem key={name}>
              <TiltCard className="group">
                <Image
                  src={img}
                  alt={`${name} club banner`}
                  width={408}
                  height={612}
                  className="h-auto w-full transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <p className="display m-0 mt-3 text-lg">{name}</p>
                <p className="m-0 mt-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                  {country}
                </p>
              </TiltCard>
            </RevealItem>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
