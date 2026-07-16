"use client";

import { createElement, type ElementType, type ReactNode, useRef } from "react";
import { useReducedMotion, useHoverCapable } from "@/hooks/useMediaFlags";
import { useReveal } from "@/hooks/useReveal";
import { useGlBridge } from "@/hooks/useGlBridge";
import { Card3D } from "@/components/three/Card3D";

interface TiltProps {
  as?: ElementType;
  reveal?: boolean;
  delay?: 1 | 2 | 3;
  className?: string;
  children?: ReactNode;
  style?: React.CSSProperties;
}

/* Every tilt card renders through one of two interchangeable paths:
   the WebGL bridge (Card3D — position/rotation driven through the
   shared scene graph) on hover-capable, motion-allowing, WebGL-capable
   browsers, or the plain DOM fallback below everywhere else. */
export function Tilt(props: TiltProps & Record<string, unknown>) {
  const bridge = useGlBridge();
  if (bridge) return <Card3D {...props} />;
  return <TiltDom {...props} />;
}

/* DOM fallback: identical to the original pointermove handler
   (±9° / perspective 700px / -4px lift), active only on hover-capable
   pointers with motion allowed — i.e. effectively static for the
   reduced-motion and touch users who land here. */
function TiltDom({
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

  // createElement instead of <Tag> — TS can't type JSX over a dynamic tag union
  return createElement(
    Tag,
    {
      ref: setRef,
      className: classes,
      onPointerMove: active
        ? (e: React.PointerEvent) => {
            const card = localRef.current;
            if (!card) return;
            const r = card.getBoundingClientRect();
            const px = (e.clientX - r.left) / r.width - 0.5;
            const py = (e.clientY - r.top) / r.height - 0.5;
            card.style.transform =
              "perspective(700px) rotateY(" + px * 9 + "deg) rotateX(" + py * -9 + "deg) translateY(-4px)";
          }
        : undefined,
      onPointerLeave: active
        ? () => {
            if (localRef.current) localRef.current.style.transform = "";
          }
        : undefined,
      ...rest,
    },
    children
  );
}
