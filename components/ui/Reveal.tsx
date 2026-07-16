"use client";

import { createElement, type ElementType, type ReactNode } from "react";
import { useReveal } from "@/hooks/useReveal";

/* Scroll-reveal wrapper: same .reveal/.in CSS transition as the original,
   driven by the shared IntersectionObserver. `delay` maps to the original
   rv1/rv2/rv3 stagger classes. */
export function Reveal({
  as: Tag = "div",
  delay,
  className = "",
  children,
  ...rest
}: {
  as?: ElementType;
  delay?: 1 | 2 | 3;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>) {
  const ref = useReveal<HTMLElement>();
  const classes = ["reveal", delay ? `rv${delay}` : "", className].filter(Boolean).join(" ");
  // createElement instead of <Tag> — TS can't type JSX over a dynamic tag union
  return createElement(Tag, { ref, className: classes, ...rest }, children);
}
