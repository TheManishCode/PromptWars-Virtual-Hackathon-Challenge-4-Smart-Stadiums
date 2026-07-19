"use client";

import { useEffect, useRef } from "react";
import { animate } from "motion/react";
import { useReducedMotion } from "@/hooks/useMediaFlags";

/* Live numeral: tweens from the previous value to the new one on each
   data tick. Writes to the DOM node directly — no re-render per frame. */
export function CountUp({
  value,
  suffix = "",
  className,
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = `${Math.round(value)}${suffix}`;
      prev.current = value;
      return;
    }
    const controls = animate(prev.current, value, {
      duration: 0.6,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        el.textContent = `${Math.round(v)}${suffix}`;
      },
    });
    prev.current = value;
    return () => controls.stop();
  }, [value, suffix, reduce]);

  return (
    <span ref={ref} className={`i18n-skip ${className ?? ""}`}>
      {Math.round(value)}
      {suffix}
    </span>
  );
}
