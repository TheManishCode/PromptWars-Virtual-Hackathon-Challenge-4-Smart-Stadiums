"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { Canvas, invalidate, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import type { Group, PerspectiveCamera } from "three";
import { subscribeCards, getCards, type GLCardEntry } from "./cardRegistry";

/* ============================================================
   One shared WebGL stage for the whole page.

   The camera is pinned so that world units equal CSS pixels on the
   z = 0 plane and the CSS perspective drei's <Html transform> derives
   from it (projectionMatrix[5] * heightHalf) comes out at exactly
   700px — the perspective(700px) every tilt card used in the original
   stylesheet. distanceFactor={400} makes drei's matrix multiplier
   exactly 1, so DOM content rendered through the bridge is pixel-1:1
   with where its placeholder sits in the document.
   ============================================================ */

const CAMERA_DIST = 700;
const DEG = Math.PI / 180;

function UiCamera() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  useLayoutEffect(() => {
    camera.fov = (2 * Math.atan(size.height / 2 / CAMERA_DIST) * 180) / Math.PI;
    camera.near = 10;
    camera.far = 4000;
    camera.position.set(0, 0, CAMERA_DIST);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size]);
  return null;
}

/** Nearest ancestor that can clip the placeholder (a scroll container
    like the players carousel). The card's fixed anchor escapes that
    clipping, so we re-apply it as a viewport-space clip-path. */
function findClipAncestor(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node && node !== document.body) {
    const { overflow, overflowX, overflowY } = getComputedStyle(node);
    if (/(auto|scroll|hidden)/.test(overflow + overflowX + overflowY)) return node;
    node = node.parentElement;
  }
  return null;
}

const Card3DObject = memo(function Card3DObject({ entry }: { entry: GLCardEntry }) {
  const group = useRef<Group>(null);
  const contentEl = useRef<HTMLDivElement | null>(null);
  const size = useThree((s) => s.size);
  const rot = useRef({ rx: 0, ry: 0, lift: 0 });
  const lastClip = useRef("");
  const clipAncestor = useMemo(() => findClipAncestor(entry.placeholder), [entry.placeholder]);

  /* Sizing: the placeholder holds the card's slot in the grid; the
     content div (rendered by drei into the anchor) mirrors the
     placeholder's box, and the placeholder's min-height follows the
     content's natural height so the grid still sizes to content. */
  useEffect(() => {
    let queued = false;
    const measure = () => {
      queued = false;
      const el = contentEl.current;
      if (!el) return;
      const pRect = entry.placeholder.getBoundingClientRect();
      const width = Math.round(pRect.width) + "px";
      if (el.style.width !== width) el.style.width = width;
      const prev = el.style.height;
      el.style.height = "auto";
      const natural = el.offsetHeight;
      el.style.height = prev;
      const minH = natural + "px";
      if (entry.placeholder.style.minHeight !== minH) entry.placeholder.style.minHeight = minH;
      const height = Math.round(entry.placeholder.getBoundingClientRect().height) + "px";
      if (el.style.height !== height) el.style.height = height;
      invalidate();
    };
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(measure);
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(entry.placeholder);
    if (contentEl.current) ro.observe(contentEl.current);
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [entry.placeholder]);

  /* Pointer tilt targets — the same ±9° / 4px-lift mapping as the
     original pointermove handler, written into the shared target and
     eased toward in the frame loop below. */
  const tilt = entry.tilt;
  const bindContent = useCallback((el: HTMLDivElement | null) => {
    contentEl.current = el;
    if (!el) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      /* CSS rotateY(px*9deg) rotateX(py*-9deg) translateY(-4px) maps to
         scene rotations ry = +px*9°, rx = +py*9° (CSS rotateX flips sign
         through the CSS3D y-mirror), lift = +4 world units (y-up). */
      tilt.ry = px * 9 * DEG;
      tilt.rx = py * 9 * DEG;
      tilt.lift = 4;
      invalidate();
    };
    const leave = () => {
      tilt.rx = 0;
      tilt.ry = 0;
      tilt.lift = 0;
      invalidate();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [tilt]);

  /* Priority -1: all card rect reads and scene-graph writes run before
     drei's Html style writes (priority 0), so layout is read once per
     frame instead of thrashing between reads and transform writes. */
  useFrame((_, delta) => {
    const g = group.current;
    const anchorEl = entry.anchor.current;
    if (!g || !anchorEl) return;

    const rect = entry.placeholder.getBoundingClientRect();
    const aRect = anchorEl.getBoundingClientRect();

    /* Anchor offset compensation: position:fixed resolves against any
       transformed ancestor (e.g. a revealed panel), not always the
       viewport — measuring the anchor keeps the math exact either way. */
    const cx = rect.left + rect.width / 2 - aRect.left;
    const cy = rect.top + rect.height / 2 - aRect.top;

    const t = entry.tilt;
    const r = rot.current;
    const k = 1 - Math.exp(-delta * 10); // ≈ the original .35s ease
    r.rx += (t.rx - r.rx) * k;
    r.ry += (t.ry - r.ry) * k;
    r.lift += (t.lift - r.lift) * k;

    g.position.set(cx - size.width / 2, -(cy - size.height / 2) + r.lift, 0);
    g.rotation.set(r.rx, r.ry, 0, "YXZ");

    if (clipAncestor) {
      const c = clipAncestor.getBoundingClientRect();
      const clip = `inset(${c.top - aRect.top}px ${aRect.left + aRect.width - c.right}px ${
        aRect.top + aRect.height - c.bottom
      }px ${c.left - aRect.left}px)`;
      if (lastClip.current !== clip) {
        lastClip.current = clip;
        anchorEl.style.clipPath = clip;
      }
    }

    // keep animating until the easing settles
    if (
      Math.abs(t.rx - r.rx) > 0.0004 ||
      Math.abs(t.ry - r.ry) > 0.0004 ||
      Math.abs(t.lift - r.lift) > 0.05
    ) {
      invalidate();
    }
  }, -1);

  return (
    <group ref={group}>
      <Html
        transform
        distanceFactor={400}
        portal={entry.anchor as React.RefObject<HTMLElement>}
        className={entry.className}
        style={entry.style}
        ref={bindContent}
      >
        {entry.content}
      </Html>
    </group>
  );
});

function StageCards() {
  const cards = useSyncExternalStore(subscribeCards, getCards, () => []);
  return (
    <>
      {cards.map((entry) => (
        <Card3DObject key={entry.id} entry={entry} />
      ))}
    </>
  );
}

export function SceneCanvas() {
  useEffect(() => {
    const inv = () => invalidate();
    window.addEventListener("scroll", inv, { capture: true, passive: true });
    window.addEventListener("resize", inv);
    return () => {
      window.removeEventListener("scroll", inv, { capture: true });
      window.removeEventListener("resize", inv);
    };
  }, []);

  return (
    <div className="gl-stage" aria-hidden="true">
      <Canvas frameloop="demand" dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
        <UiCamera />
        <StageCards />
      </Canvas>
    </div>
  );
}
