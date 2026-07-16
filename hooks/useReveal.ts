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

/** Attach to any element carrying the .reveal class. */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = getObserver();
    observer.observe(el);
    return () => observer.unobserve(el);
  }, []);
  return ref;
}
