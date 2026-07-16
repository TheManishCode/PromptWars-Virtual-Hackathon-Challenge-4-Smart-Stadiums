"use client";

import { HeroPlayerSvg, HeroTrophySvg } from "@/components/svg/decorative";
import { useGlBridge } from "@/hooks/useGlBridge";
import { HeroGLCanvas } from "@/components/three/HeroGL";

/* Hero. On the classic path the parallax transforms are applied by
   useHeroParallax (via the original element ids); on the WebGL path
   HeroGLCanvas draws the player/trophy as textured planes over the same
   (visibility-hidden) slots and moves them through the scene graph. */
export function HeroSection() {
  const glBridge = useGlBridge();
  return (
    <section className="hero inner" aria-label="Welcome">
      <div className="hero-texture" aria-hidden="true" />
      {glBridge && <HeroGLCanvas />}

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
