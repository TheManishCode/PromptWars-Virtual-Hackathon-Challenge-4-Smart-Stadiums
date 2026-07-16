"use client";

import { useEffect, useRef, useState } from "react";
import { invalidate, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { LayerCanvas } from "./LayerCanvas";

/* ============================================================
   WebGL hero + ghost-word layers.

   Each layer keeps its original DOM element as an invisible layout
   slot (visibility:hidden — the flex/absolute geometry, media queries
   and translations all stay CSS/DOM-driven) and draws a rasterized
   texture plane over it, tracked to the slot every frame. The
   parallax that used to be a style.transform on the element is the
   plane's position/rotation in the scene graph, with the exact
   multipliers of the original scroll handler (0.16/0.008deg player,
   0.06 trophy, -0.05 ghost word).
   ============================================================ */

interface TexState {
  tex: THREE.CanvasTexture;
  w: number;
  h: number;
}

function useSlotTracking(
  mesh: React.RefObject<THREE.Mesh | null>,
  elRef: React.RefObject<HTMLElement | null>,
  opacityRef: React.RefObject<number>,
  parallax: { x?: number; y?: number; rotDegPerPx?: number }
) {
  const gl = useThree((s) => s.gl);
  useFrame(() => {
    const el = elRef.current;
    const m = mesh.current;
    if (!el || !m) return;
    const cRect = gl.domElement.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    const scrollY = window.scrollY;
    const cx = rect.left + rect.width / 2 - cRect.left;
    const cy = rect.top + rect.height / 2 - cRect.top;
    m.position.set(
      cx - cRect.width / 2 + scrollY * (parallax.x || 0),
      -(cy - cRect.height / 2) - scrollY * (parallax.y || 0),
      0
    );
    // CSS rotate() is clockwise; three's z rotation is counter-clockwise
    m.rotation.z = -scrollY * (parallax.rotDegPerPx || 0) * (Math.PI / 180);
    (m.material as THREE.MeshBasicMaterial).opacity = opacityRef.current ?? 1;
  });
}

/** An SVG asset drawn at its slot's rendered size (re-rasterized on
    resize), optionally with the player's CSS drop-shadow baked in. */
function SvgLayer({
  elementId,
  url,
  shadow = false,
  parallax,
}: {
  elementId: string;
  url: string;
  shadow?: boolean;
  parallax: { x?: number; y?: number; rotDegPerPx?: number };
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const elRef = useRef<HTMLElement | null>(null);
  const opacityRef = useRef(1);
  const [state, setState] = useState<TexState | null>(null);

  useEffect(() => {
    const el = document.getElementById(elementId);
    elRef.current = el;
    if (!el) return;
    el.style.visibility = "hidden"; // the plane draws it; the slot keeps layout
    const img = new Image();
    let tex: THREE.CanvasTexture | null = null;
    const pad = shadow ? 140 : 0; // room for the drop-shadow to bleed, like CSS filter
    const draw = () => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !img.complete || !img.naturalWidth) return;
      opacityRef.current = parseFloat(getComputedStyle(el).opacity) || 1;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round((rect.width + pad * 2) * dpr);
      canvas.height = Math.round((rect.height + pad * 2) * dpr);
      const ctx = canvas.getContext("2d")!;
      ctx.scale(dpr, dpr);
      if (shadow) {
        // .hero-player's filter: drop-shadow(0 30px 50px rgba(0,0,0,.5))
        try {
          ctx.filter = "drop-shadow(0px 30px 50px rgba(0,0,0,0.5))";
        } catch {
          /* filter unsupported — shadow is decorative */
        }
      }
      ctx.drawImage(img, pad, pad, rect.width, rect.height);
      tex?.dispose();
      tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      setState({ tex, w: rect.width + pad * 2, h: rect.height + pad * 2 });
      invalidate();
    };
    img.onload = draw;
    img.src = url;
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => {
      ro.disconnect();
      el.style.visibility = "";
      tex?.dispose();
    };
  }, [elementId, url, shadow]);

  useSlotTracking(mesh, elRef, opacityRef, parallax);

  if (!state) return null;
  return (
    <mesh ref={mesh}>
      <planeGeometry key={`${state.w}x${state.h}`} args={[state.w, state.h]} />
      <meshBasicMaterial map={state.tex} transparent depthWrite={false} />
    </mesh>
  );
}

/** The ghost word, rasterized with the element's own computed font so
    the Poppins outline matches; re-drawn when translatePage swaps the
    text or the clamp() font size changes on resize. */
function TextLayer({
  elementId,
  parallax,
}: {
  elementId: string;
  parallax: { x?: number; y?: number; rotDegPerPx?: number };
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const elRef = useRef<HTMLElement | null>(null);
  const opacityRef = useRef(1);
  const [state, setState] = useState<TexState | null>(null);

  useEffect(() => {
    const el = document.getElementById(elementId);
    elRef.current = el;
    if (!el) return;
    el.style.visibility = "hidden";
    let tex: THREE.CanvasTexture | null = null;
    const draw = () => {
      const rect = el.getBoundingClientRect();
      const text = (el.textContent || "").trim();
      if (!rect.width || !text) return;
      const cs = getComputedStyle(el);
      const pad = 20;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round((rect.width + pad * 2) * dpr);
      canvas.height = Math.round((rect.height + pad * 2) * dpr);
      const ctx = canvas.getContext("2d")!;
      ctx.scale(dpr, dpr);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      // -webkit-text-stroke: 1px rgba(255,255,255,0.05) on transparent fill
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1;
      const m = ctx.measureText(text);
      const glyphH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      const baseline = pad + m.actualBoundingBoxAscent + (rect.height - glyphH) / 2;
      ctx.strokeText(text, pad, baseline);
      tex?.dispose();
      tex = new THREE.CanvasTexture(canvas);
      setState({ tex, w: rect.width + pad * 2, h: rect.height + pad * 2 });
      invalidate();
    };
    // Fonts may still be loading on first draw; redo once they settle.
    draw();
    document.fonts?.ready.then(draw).catch(() => {});
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    const mo = new MutationObserver(draw);
    mo.observe(el, { characterData: true, childList: true, subtree: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
      el.style.visibility = "";
      tex?.dispose();
    };
  }, [elementId]);

  useSlotTracking(mesh, elRef, opacityRef, parallax);

  if (!state) return null;
  return (
    <mesh ref={mesh}>
      <planeGeometry key={`${state.w}x${state.h}`} args={[state.w, state.h]} />
      <meshBasicMaterial map={state.tex} transparent depthWrite={false} />
    </mesh>
  );
}

/** Mounted inside .hero (which is position:relative + overflow:hidden,
    clipping exactly like the DOM layers it replaces). Same z-index as
    the original .hero-player (1): below the headline so translated
    text stays legible over the illustration. */
export function HeroGLCanvas() {
  return (
    <LayerCanvas className="hero-gl">
      <SvgLayer
        elementId="hero-player"
        url="/svg/hero/player.svg"
        shadow
        parallax={{ y: 0.16, rotDegPerPx: 0.008 }}
      />
      <SvgLayer elementId="hero-trophy" url="/svg/hero/trophy.svg" parallax={{ y: 0.06 }} />
    </LayerCanvas>
  );
}

/** Mounted inside .score-area right after the ghost word div — z-index 0,
    under the tabs and the match cards, exactly like the DOM ghost word. */
export function GhostGLCanvas() {
  return (
    <LayerCanvas className="ghost-gl">
      <TextLayer elementId="ghost-word" parallax={{ x: -0.05 }} />
    </LayerCanvas>
  );
}
