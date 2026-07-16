"use client";

import { useState } from "react";
import { useReducedMotion, useHoverCapable } from "./useMediaFlags";

let webglSupport: boolean | null = null;

function detectWebGL(): boolean {
  if (webglSupport !== null) return webglSupport;
  try {
    const c = document.createElement("canvas");
    webglSupport = !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

/** Single source of truth for whether the WebGL card bridge runs.
    Reduced-motion and touch-only users get the plain DOM rendering —
    neither tilt nor parallax does anything for them in the original,
    so there is nothing for WebGL to add, only cost. */
export function useGlBridge(): boolean {
  const reducedMotion = useReducedMotion();
  const hoverCapable = useHoverCapable();
  const [webgl] = useState(() => typeof window !== "undefined" && detectWebGL());
  return !reducedMotion && hoverCapable && webgl;
}
