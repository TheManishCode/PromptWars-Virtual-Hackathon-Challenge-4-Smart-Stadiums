"use client";

import { useEffect, type CSSProperties, type ReactNode } from "react";
import { Canvas, invalidate } from "@react-three/fiber";
import { UiCamera } from "./uiCamera";

/* A small dedicated WebGL layer, absolutely positioned inside a section.

   Why not the one shared overlay canvas? The original page interleaves
   these decorative layers with real content in z: the hero player paints
   below the headline (so translated text stays legible over it) and the
   ghost word paints below the match cards. A fixed full-viewport canvas
   sits at a single z-index and cannot reproduce that ordering, so the
   hero scene, ghost word and bowl each render in their own transparent
   canvas placed at the exact z-index the DOM layer occupied. The shared
   canvas remains the home of the 17 bridged tilt cards. */

export function LayerCanvas({
  className = "",
  style,
  children,
}: {
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  // demand loop: redraw on scroll/resize (slot rects and parallax move)
  useEffect(() => {
    const inv = () => invalidate();
    window.addEventListener("scroll", inv, { capture: true, passive: true });
    window.addEventListener("resize", inv);
    return () => {
      window.removeEventListener("scroll", inv, { capture: true });
      window.removeEventListener("resize", inv);
    };
  }, []);

  return (
    <div className={`gl-layer ${className}`} style={style} aria-hidden="true">
      <Canvas frameloop="demand" dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
        <UiCamera />
        {children}
      </Canvas>
    </div>
  );
}
