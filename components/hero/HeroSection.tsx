"use client";

import Image from "next/image";

/* Hero. The parallax transforms are applied by useHeroParallax via the
   element ids; sizing and position come from the .hero-player rule. */
export function HeroSection() {
  return (
    <section className="hero inner" aria-label="Welcome">
      <div className="hero-texture" aria-hidden="true" />

      <Image
        id="hero-player"
        className="hero-player"
        src="/assets/hero/ronaldo.png"
        alt=""
        width={612}
        height={408}
        priority
        aria-hidden="true"
      />

      <h1 className="hero-headline">
        <span className="line">Meridian</span>
        <span className="line">Worldcup</span>
      </h1>

      <p className="hero-copy">
        The FIFA World Cup 2026 comes to Meridian Field. One GenAI reasoning layer guides 60,000 fans in seven
        languages and hands ops the answer before the bottleneck happens.
      </p>
    </section>
  );
}
