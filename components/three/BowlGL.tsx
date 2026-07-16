"use client";

import type { ReactNode } from "react";

/* TEMPORARY STUB — Phase 6 replaces this with the real WebGL bowl
   (annulus wedges via THREE.Shape + ExtrudeGeometry, zone colors from
   getComputedStyle, CatmullRom ball path). Until then every visitor
   gets the SVG fallback, which is also what reduced-motion and
   non-WebGL users will keep getting from the finished component. */
export function BowlGL({ fallback }: { fallback: ReactNode }) {
  return <>{fallback}</>;
}
