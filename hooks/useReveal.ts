"use client";

import { useEffect, useRef } from "react";

/* One shared IntersectionObserver for every .reveal element, same as the
   original (threshold 0.14, one-shot .in class, unobserve after firing).
   The CSS transition and the reduced-motion override live unchanged in
   globals.css, so behavior under prefers-reduced-motion is identical. */

let sharedObserver: IntersectionObserver | null = null;

function getObserver(): IntersectionObserver {
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add("in");
            sharedObserver!.unobserve(en.target);
          }
        });
      },
      { threshold: 0.14 }
    );
  }
  return sharedObserver;
}

/** Observe an element you already hold a ref to; `enabled` gates it so
    callers with an optional reveal can keep hook order stable. */
export function useRevealOn<T extends HTMLElement>(ref: React.RefObject<T | null>, enabled = true) {
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const observer = getObserver();
    observer.observe(el);
    return () => observer.unobserve(el);
  }, [ref, enabled]);
}

/** Attach to any element carrying the .reveal class. */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  useRevealOn(ref);
  return ref;
}
