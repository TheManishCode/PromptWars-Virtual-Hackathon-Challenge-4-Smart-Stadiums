"use client";

import { type ElementType, type ReactNode, useRef } from "react";
import { useReducedMotion, useHoverCapable } from "@/hooks/useMediaFlags";
import { useReveal } from "@/hooks/useReveal";

/* DOM fallback for the 3D tilt cards: identical to the original
   pointermove handler (±9° / perspective 700px / -4px lift), active only
   on hover-capable pointers with motion allowed. The WebGL-bridged path
   (components/three/Card3D) replaces this wholesale for capable desktops;
   this version is what reduced-motion and touch users keep. */
export function Tilt({
  as: Tag = "div",
  reveal = true,
  delay,
  className = "",
  children,
  ...rest
}: {
  as?: ElementType;
  reveal?: boolean;
  delay?: 1 | 2 | 3;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>) {
  const revealRef = useReveal<HTMLElement>();
  const localRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();
  const hoverCapable = useHoverCapable();
  const active = !reducedMotion && hoverCapable;

  const setRef = (el: HTMLElement | null) => {
    localRef.current = el;
    if (reveal) revealRef.current = el;
  };

  const classes = ["tilt", reveal ? "reveal" : "", delay ? `rv${delay}` : "", className]
    .filter(Boolean)
    .join(" ");

  return (
    <Tag
      ref={setRef}
      className={classes}
      onPointerMove={
        active
          ? (e: React.PointerEvent) => {
              const card = localRef.current;
              if (!card) return;
              const r = card.getBoundingClientRect();
              const px = (e.clientX - r.left) / r.width - 0.5;
              const py = (e.clientY - r.top) / r.height - 0.5;
              card.style.transform =
                "perspective(700px) rotateY(" + px * 9 + "deg) rotateX(" + py * -9 + "deg) translateY(-4px)";
            }
          : undefined
      }
      onPointerLeave={
        active
          ? () => {
              if (localRef.current) localRef.current.style.transform = "";
            }
          : undefined
      }
      {...rest}
    >
      {children}
    </Tag>
  );
}
