"use client";

import { type ElementType, type ReactNode, useRef } from "react";
import { useReducedMotion, useHoverCapable } from "@/hooks/useMediaFlags";
import { useRevealOn } from "@/hooks/useReveal";

interface TiltProps {
  as?: ElementType;
  reveal?: boolean;
  delay?: 1 | 2 | 3;
  className?: string;
  children?: ReactNode;
  style?: React.CSSProperties;
}

/* Pointer-tilt card, identical to the original pointermove handler
   (±9° / perspective 700px / -4px lift), active only on hover-capable
   pointers with motion allowed — i.e. effectively static for
   reduced-motion and touch users. */
export function Tilt({
  as: Tag = "div",
  reveal = true,
  delay,
  className = "",
  children,
  ...rest
}: TiltProps & Record<string, unknown>) {
  const localRef = useRef<HTMLElement | null>(null);
  useRevealOn(localRef, reveal);
  const reducedMotion = useReducedMotion();
  const hoverCapable = useHoverCapable();
  const active = !reducedMotion && hoverCapable;

  const classes = ["tilt", reveal ? "reveal" : "", delay ? `rv${delay}` : "", className]
    .filter(Boolean)
    .join(" ");

  // loosen the union so JSX accepts the dynamic tag with arbitrary props
  const Comp = Tag as unknown as (props: Record<string, unknown>) => ReactNode;
  return (
    <Comp
      ref={localRef}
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
    </Comp>
  );
}
