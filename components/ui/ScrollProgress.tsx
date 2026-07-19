"use client";

import { motion, useScroll, useSpring } from "motion/react";

/* Volt progress hairline pinned to the top of the page. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 28 });
  return (
    <motion.div
      aria-hidden="true"
      className="fixed inset-x-0 top-0 z-[90] h-[2px] origin-left bg-volt"
      style={{ scaleX }}
    />
  );
}
