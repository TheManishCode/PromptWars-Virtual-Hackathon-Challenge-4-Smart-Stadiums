"use client";

import type { ReactNode } from "react";
import { useRef } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";
import { useHoverCapable, useReducedMotion } from "@/hooks/useMediaFlags";

/* Pointer-tilt card. Motion values only — zero React state per pointer
   move. Disabled on touch devices and under prefers-reduced-motion. */
export function TiltCard({
  children,
  className,
  max = 8,
}: {
  children: ReactNode;
  className?: string;
  max?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const hoverable = useHoverCapable();
  const active = hoverable && !reduce;

  const rx = useSpring(useMotionValue(0), { stiffness: 260, damping: 24 });
  const ry = useSpring(useMotionValue(0), { stiffness: 260, damping: 24 });
  const lift = useSpring(useMotionValue(0), { stiffness: 260, damping: 24 });

  const onPointerMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!active || !el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    rx.set(-py * max);
    ry.set(px * max);
    lift.set(-4);
  };

  const onPointerLeave = () => {
    rx.set(0);
    ry.set(0);
    lift.set(0);
  };

  return (
    <motion.div
      ref={ref}
      className={className}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      style={
        active
          ? { rotateX: rx, rotateY: ry, y: lift, transformPerspective: 700 }
          : undefined
      }
    >
      {children}
    </motion.div>
  );
}
