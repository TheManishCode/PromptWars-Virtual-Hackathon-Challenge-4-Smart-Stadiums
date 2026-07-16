"use client";

import { useSyncExternalStore } from "react";

/* The original read both flags once at script start; matchMedia
   subscriptions keep the same gating live if the OS setting changes
   mid-session, and useSyncExternalStore keeps them SSR-safe. */

function subscribeTo(query: string) {
  return (onChange: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  };
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const HOVER_QUERY = "(hover: hover) and (pointer: fine)";

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeTo(REDUCED_MOTION_QUERY),
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false
  );
}

export function useHoverCapable(): boolean {
  return useSyncExternalStore(
    subscribeTo(HOVER_QUERY),
    () => window.matchMedia(HOVER_QUERY).matches,
    () => false
  );
}
