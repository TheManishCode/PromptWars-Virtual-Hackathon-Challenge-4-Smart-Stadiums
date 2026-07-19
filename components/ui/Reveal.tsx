"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { fadeUp, staggerChildren, viewportOnce } from "@/lib/motion";

/* One-shot entrance on viewport enter. `stagger` makes the wrapper an
   orchestrator whose direct motion-children cascade in. */
export function Reveal({
  children,
  className,
  stagger = false,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  stagger?: boolean;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={stagger ? staggerChildren(0.07, delay) : fadeUp}
      initial={reduce ? false : "hidden"}
      whileInView="show"
      viewport={viewportOnce}
    >
      {children}
    </motion.div>
  );
}

/* Child item for a staggering Reveal wrapper. */
export function RevealItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div className={className} variants={fadeUp}>
      {children}
    </motion.div>
  );
}
