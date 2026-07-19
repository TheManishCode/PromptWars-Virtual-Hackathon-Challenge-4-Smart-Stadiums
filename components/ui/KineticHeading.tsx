"use client";

import { motion, useReducedMotion } from "motion/react";
import { maskUp, staggerChildren, viewportOnce } from "@/lib/motion";

/* Section display type: each line rises out of an overflow-hidden mask.
   Lines are plain strings so the i18n DOM walker still sees text nodes. */
export function KineticHeading({
  lines,
  as: Tag = "h2",
  className = "",
  id,
}: {
  lines: string[];
  as?: "h1" | "h2" | "h3";
  className?: string;
  id?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      variants={staggerChildren(0.09)}
      initial={reduce ? false : "hidden"}
      whileInView="show"
      viewport={viewportOnce}
    >
      <Tag id={id} className={`display ${className}`}>
        {lines.map((line) => (
          <span key={line} className="block overflow-hidden">
            <motion.span className="block" variants={maskUp}>
              {line}
            </motion.span>
          </span>
        ))}
      </Tag>
    </motion.div>
  );
}
