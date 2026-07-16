"use client";

import { useEffect } from "react";
import { useReducedMotion } from "./useMediaFlags";

/* DOM hero parallax: player, trophy and ghost word drift at different
   depths. Same unbounded scrollY multipliers as the original (0.16 /
   0.008deg, 0.06, -0.05), computed synchronously on scroll with an rAF
   pass on top purely for frame-aligned smoothing. Skipped entirely under
   prefers-reduced-motion, exactly like before, and disabled (enabled =
   false) when the WebGL hero drives the same layers through the scene
   graph — a DOM transform would move the slots the planes track. */
export function useHeroParallax(enabled = true) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!enabled || reducedMotion) return;
    const heroPlayer = document.getElementById("hero-player");
    const heroTrophy = document.getElementById("hero-trophy");
    const ghostWord = document.getElementById("ghost-word");
    if (!heroPlayer) return;

    const applyParallax = () => {
      const y = window.scrollY;
      heroPlayer.style.transform = "translate3d(0," + y * 0.16 + "px,0) rotate(" + y * 0.008 + "deg)";
      if (heroTrophy) heroTrophy.style.transform = "translate3d(0," + y * 0.06 + "px,0)";
      if (ghostWord) ghostWord.style.transform = "translate3d(" + y * -0.05 + "px,0,0)";
    };
    let parallaxRaf = false;
    const onParallaxScroll = () => {
      applyParallax();
      if (parallaxRaf) return;
      parallaxRaf = true;
      requestAnimationFrame(() => {
        parallaxRaf = false;
        applyParallax();
      });
    };
    window.addEventListener("scroll", onParallaxScroll, { passive: true });
    applyParallax();
    return () => {
      window.removeEventListener("scroll", onParallaxScroll);
      heroPlayer.style.transform = "";
      if (heroTrophy) heroTrophy.style.transform = "";
      if (ghostWord) ghostWord.style.transform = "";
    };
  }, [enabled, reducedMotion]);
}
