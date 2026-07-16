"use client";

import Image from "next/image";
import { Reveal } from "@/components/ui/Reveal";
import { Tilt } from "@/components/ui/Tilt";

/* Club banner artwork (408×612 PNGs with transparent rounded
   corners) — each banner is a complete poster, so the card is the
   image plus a caption, same treatment as the player cards. */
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

const DELAYS = [undefined, 1, 2, 3] as const;

export function TeamsSection() {
  return (
    <section className="inner teams-wrap" id="teams" aria-label="Top teams">
      <div className="teams-head">
        <Reveal as="h2" className="sec-head">
          Top
          <br />
          <span className="tone">Teams</span>
        </Reveal>
        <Reveal as="p" className="blurb" delay={1}>
          The clubs whose stars carry this tournament — follow their banners through the group stage and onto
          Meridian Field.
        </Reveal>
      </div>

      <div className="teams-grid">
        {TEAMS.map(({ img, name, country }, i) => (
          <Tilt key={name} className="team-card" delay={DELAYS[i % DELAYS.length]}>
            <Image className="team-img" src={img} alt={`${name} club banner`} width={408} height={612} />
            <p className="team-name">{name}</p>
            <p className="team-country">{country}</p>
          </Tilt>
        ))}
      </div>
    </section>
  );
}
