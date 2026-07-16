"use client";

import {
  createElement,
  type CSSProperties,
  type ElementType,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { registerCard, unregisterCard, updateCard } from "./cardRegistry";

/* ============================================================
   DOM side of the WebGL card bridge.

   Renders the card's slot in the document — a placeholder that keeps
   the original grid layout and document order — plus a fixed-position
   anchor inside it that drei's <Html transform> portals the real card
   content into. Because the content stays inside the placeholder in
   the DOM, tab order and screen-reader order are identical to the
   plain rendering; only the visual transform comes from the scene
   graph. Card3DObject (SceneCanvas.tsx) does the 3D work.
   ============================================================ */

export function Card3D({
  as: Tag = "div",
  reveal = true,
  delay,
  className = "",
  children,
  style,
  ...rest
}: {
  as?: ElementType;
  reveal?: boolean;
  delay?: 1 | 2 | 3;
  className?: string;
  children?: ReactNode;
  style?: CSSProperties;
} & Record<string, unknown>) {
  const placeholderRef = useRef<HTMLElement | null>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const idRef = useRef<number | null>(null);
  const [revealed, setRevealed] = useState(!reveal);

  /* Same one-shot reveal trigger as useReveal (threshold 0.14), observed
     on the placeholder since that is what sits in the document flow. The
     .reveal/.in CSS then runs on the bridged content div, so timing and
     easing match the DOM rendering exactly. */
  useEffect(() => {
    if (!reveal || revealed) return;
    const el = placeholderRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.14 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reveal, revealed]);

  const contentClassName = [
    "gl-card-html",
    "tilt",
    reveal ? "reveal" : "",
    delay ? `rv${delay}` : "",
    revealed ? "in" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  /* Extra props (role, aria-label…) describe the card content, so they
     ride along on a boxless wrapper inside it — the placeholder itself
     is visibility-hidden and outside the accessibility tree. */
  const content = Object.keys(rest).length ? (
    <div style={{ display: "contents" }} {...rest}>
      {children}
    </div>
  ) : (
    children
  );

  useLayoutEffect(() => {
    const placeholder = placeholderRef.current;
    if (!placeholder) return;
    const id = registerCard({
      placeholder,
      anchor: anchorRef,
      content,
      className: contentClassName,
      style,
    });
    idRef.current = id;
    return () => {
      unregisterCard(id);
      idRef.current = null;
      placeholder.style.minHeight = "";
    };
    // registration happens once; the effect below keeps the entry fresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    if (idRef.current !== null) {
      updateCard(idRef.current, { content, className: contentClassName, style });
    }
  });

  // createElement instead of <Tag> — TS can't type JSX over a dynamic tag union
  return createElement(
    Tag,
    { ref: placeholderRef, className: `gl-placeholder ${className}` },
    <div className="gl-card-anchor" ref={anchorRef} />
  );
}
