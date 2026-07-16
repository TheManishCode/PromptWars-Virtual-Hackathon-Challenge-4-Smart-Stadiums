"use client";

import { HeroPlayerSvg, HeroTrophySvg } from "@/components/svg/decorative";

/* DOM hero. The parallax transforms are applied by useHeroParallax (via the
   original element ids) for the classic path; the WebGL hero scene replaces
   the visuals for capable browsers in the Three.js phase. */
export function HeroSection() {
  return (
    <section className="hero inner" aria-label="Welcome">
      <div className="hero-texture" aria-hidden="true" />

      <HeroPlayerSvg />

      <h1 className="hero-headline">
        <span className="line line1">
          Meridian
          <HeroTrophySvg />
        </span>
        <span className="line">Worldcup</span>
      </h1>

      <p className="hero-copy">
        The FIFA World Cup 2026 comes to Meridian Field. One GenAI reasoning layer guides 60,000 fans in seven
        languages and hands ops the answer before the bottleneck happens.
      </p>
    </section>
  );
}
