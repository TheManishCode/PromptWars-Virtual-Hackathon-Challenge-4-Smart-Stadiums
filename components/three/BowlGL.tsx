"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { invalidate, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "@/lib/store";
import { useGlBridge } from "@/hooks/useGlBridge";
import { LayerCanvas } from "./LayerCanvas";
import { BOWL, BOWL_ORDER, BOWL_SHORT, segmentAngles } from "@/lib/bowl";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { occupancyStatus } from "@/lib/logic.js";

/* ============================================================
   WebGL Live Pulse bowl. Same geometry as the SVG fallback — the
   annulus wedges are built from lib/bowl.ts's ellipse parameters as
   extruded shapes, the pitch is the SVG's vector markings rasterized
   to a texture, and the ball runs the SVG's SMIL cubic path as a
   three.js CurvePath. Zone colors are read from the same CSS custom
   properties the rest of the page uses, so high-contrast mode recolors
   the bowl exactly like it recolors every badge.
   ============================================================ */

/* Local scene units are the fallback SVG's viewBox units (640×400),
   origin at the bowl center, y up: (x, y)svg -> (x-320, 200-y). */
const W = 640;
const H = 400;
const sx = (x: number) => x - W / 2;
const sy = (y: number) => H / 2 - y;

function zoneColorMap(): Record<string, string> {
  const cs = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    low: read("--z-low", "#8fb4c9"),
    normal: read("--z-normal", "#35b26a"),
    elevated: read("--z-elevated", "#f0b33c"),
    critical: read("--z-critical", "#e8563f"),
  };
}

/** Annulus wedge between angles a1..a2 (bowl degrees, 0 at top,
    clockwise), sampled as a polyline — same points the SVG arcs pass
    through — then extruded a little toward the camera. */
function wedgeGeometry(a1: number, a2: number): THREE.ExtrudeGeometry {
  const pt = (rx: number, ry: number, deg: number): [number, number] => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [sx(BOWL.cx + rx * Math.cos(rad)), sy(BOWL.cy + ry * Math.sin(rad))];
  };
  const shape = new THREE.Shape();
  const STEPS = 24;
  for (let i = 0; i <= STEPS; i++) {
    const [x, y] = pt(BOWL.rxO, BOWL.ryO, a1 + ((a2 - a1) * i) / STEPS);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = STEPS; i >= 0; i--) {
    const [x, y] = pt(BOWL.rxI, BOWL.ryI, a1 + ((a2 - a1) * i) / STEPS);
    shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 10, bevelEnabled: false });
  geo.translate(0, 0, -10); // extrude away from the camera; front face at z=0
  return geo;
}

function ZoneWedge({ index, zoneId, colors }: { index: number; zoneId: string; colors: Record<string, string> }) {
  const value = useStore((s) => s.occupancy[zoneId]);
  const status = occupancyStatus(value) as { level: string; label: string };
  const { a1, a2 } = segmentAngles(index);

  const geometry = useMemo(() => wedgeGeometry(a1, a2), [a1, a2]);
  const edges = useMemo(() => new THREE.EdgesGeometry(geometry, 30), [geometry]);
  const material = useRef<THREE.MeshBasicMaterial>(null);
  const target = useMemo(() => new THREE.Color(), []);
  const critical = status.level === "critical";

  useEffect(() => () => {
    geometry.dispose();
    edges.dispose();
  }, [geometry, edges]);

  useEffect(() => {
    target.set(colors[status.level] || "#888888");
    if (material.current && material.current.color.getHex() === 0) {
      material.current.color.copy(target);
    }
    invalidate();
  }, [colors, status.level, target]);

  /* fill transition 1.2s (CSS: .zone-seg { transition: fill 1.2s })
     approximated with exponential easing; critical segments pulse
     opacity 1 -> 0.6 like the seg-pulse keyframes. */
  useFrame(({ clock }, delta) => {
    const m = material.current;
    if (!m) return;
    let busy = false;
    if (!m.color.equals(target)) {
      m.color.lerp(target, 1 - Math.exp(-delta * 3.5));
      if (
        Math.abs(m.color.r - target.r) + Math.abs(m.color.g - target.g) + Math.abs(m.color.b - target.b) <
        0.004
      ) {
        m.color.copy(target);
      } else {
        busy = true;
      }
    }
    const opacity = critical ? 0.8 + 0.2 * Math.cos((clock.elapsedTime / 1.6) * Math.PI * 2) : 1;
    if (Math.abs(m.opacity - opacity) > 0.002) {
      m.opacity = opacity;
      busy = true;
    }
    if (critical) busy = true;
    if (busy) invalidate();
  });

  return (
    <group>
      <mesh geometry={geometry}>
        <meshBasicMaterial ref={material} transparent color={new THREE.Color(0x000000)} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#10151e" transparent opacity={0.9} />
      </lineSegments>
    </group>
  );
}

/** name + live percentage at the wedge midpoint, drawn into a small
    canvas texture with the page's mono font and redrawn on change. */
function SegLabel({ index, zoneId }: { index: number; zoneId: string }) {
  const value = useStore((s) => s.occupancy[zoneId]);
  const { mid } = segmentAngles(index);
  const [texture, setTexture] = useState<{ tex: THREE.CanvasTexture; w: number; h: number } | null>(null);

  useEffect(() => {
    const family =
      getComputedStyle(document.documentElement).getPropertyValue("--font-jbmono").trim() || "monospace";
    const w = 120;
    const h = 40;
    const scale = 3;
    const canvas = document.createElement("canvas");
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext("2d")! as CanvasRenderingContext2D & { letterSpacing?: string };
    ctx.scale(scale, scale);
    ctx.textAlign = "center";
    // .seg-label: 10.5px, rgba(255,255,255,.9), 0.06em tracking
    ctx.font = `10.5px ${family}, monospace`;
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0.63px";
    ctx.fillText(BOWL_SHORT[zoneId], w / 2, 14);
    // .seg-pct: 700 13px, #fff
    ctx.font = `700 13px ${family}, monospace`;
    ctx.fillStyle = "#FFFFFF";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    ctx.fillText(value + "%", w / 2, 31);
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    setTexture({ tex, w, h });
    invalidate();
    return () => tex.dispose();
  }, [zoneId, value]);

  if (!texture) return null;
  const rxM = (BOWL.rxO + BOWL.rxI) / 2;
  const ryM = (BOWL.ryO + BOWL.ryI) / 2;
  const rad = ((mid - 90) * Math.PI) / 180;
  const px = BOWL.cx + rxM * Math.cos(rad);
  const py = BOWL.cy + ryM * Math.sin(rad);
  return (
    <mesh position={[sx(px), sy(py + 4.5), 6]}>
      <planeGeometry args={[texture.w, texture.h]} />
      <meshBasicMaterial map={texture.tex} transparent depthWrite={false} />
    </mesh>
  );
}

/** The SVG pitch group rasterized once: gradient turf, mow stripes,
    halfway line, center circle, boxes. */
function Pitch() {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const scale = 4;
    const w = 190;
    const h = 120;
    const canvas = document.createElement("canvas");
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(scale, scale);
    // turf (SVG rect x225 y140 w190 h120 rx8, gradient #155C39 -> #0E4A2C)
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#155C39");
    grad.addColorStop(1, "#0E4A2C");
    const rr = (x: number, y: number, rw: number, rh: number, r: number) => {
      ctx.beginPath();
      ctx.roundRect(x, y, rw, rh, r);
    };
    rr(0.7, 0.7, w - 1.4, h - 1.4, 8);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // mow stripes (x245/305/365, width 30)
    ctx.fillStyle = "rgba(255,255,255,0.028)";
    [20, 80, 140].forEach((x) => ctx.fillRect(x, 0, 30, h));
    // halfway line + center circle
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 21, 0, Math.PI * 2);
    ctx.stroke();
    // penalty boxes (x225 y170 w26 h60 and mirrored)
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 1.1;
    ctx.strokeRect(0.55, 30, 26, 60);
    ctx.strokeRect(w - 26.55, 30, 26, 60);
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    return tex;
  }, []);

  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;
  return (
    <mesh position={[0, 0, 2]}>
      <planeGeometry args={[190, 120]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

/** The SMIL ball path (three cubic Béziers closing a loop, 13s) as a
    CurvePath; runs only while the bowl is on screen and motion is on. */
function Ball() {
  const curve = useMemo(() => {
    const v = (x: number, y: number) => new THREE.Vector3(sx(x), sy(y), 4);
    const path = new THREE.CurvePath<THREE.Vector3>();
    path.add(new THREE.CubicBezierCurve3(v(320, 200), v(270, 168), v(250, 225), v(292, 238)));
    path.add(new THREE.CubicBezierCurve3(v(292, 238), v(340, 252), v(396, 232), v(388, 196)));
    path.add(new THREE.CubicBezierCurve3(v(388, 196), v(380, 162), v(330, 158), v(320, 200)));
    return path;
  }, []);

  const ball = useRef<THREE.Group>(null);
  const visible = useRef(true);
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      visible.current = entries.some((e) => e.isIntersecting);
      if (visible.current) invalidate();
    });
    io.observe(gl.domElement);
    return () => io.disconnect();
  }, [gl]);

  useFrame(({ clock }) => {
    if (!ball.current) return;
    const t = (clock.elapsedTime % 13) / 13;
    ball.current.position.copy(curve.getPointAt(t));
    if (visible.current) invalidate();
  });

  return (
    <group ref={ball}>
      {/* white ball with the SVG's dark 1px rim */}
      <mesh>
        <circleGeometry args={[5, 24]} />
        <meshBasicMaterial color="#0E3B26" />
      </mesh>
      <mesh position={[0, 0, 0.5]}>
        <circleGeometry args={[4.5, 24]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
    </group>
  );
}

function BowlScene() {
  const size = useThree((s) => s.size);
  const highContrast = useStore((s) => s.highContrast);
  const [colors, setColors] = useState<Record<string, string>>(() => zoneColorMap());

  // Re-read the CSS custom properties when high-contrast mode toggles the
  // html.hc class — same source of truth as every badge on the page.
  useEffect(() => {
    setColors(zoneColorMap());
  }, [highContrast]);

  const scale = size.width / W;
  return (
    <group scale={[scale, scale, scale]}>
      {BOWL_ORDER.map((zoneId, i) => (
        <ZoneWedge key={zoneId} index={i} zoneId={zoneId} colors={colors} />
      ))}
      {BOWL_ORDER.map((zoneId, i) => (
        <SegLabel key={zoneId} index={i} zoneId={zoneId} />
      ))}
      <Pitch />
      <Ball />
    </group>
  );
}

export function BowlGL({ fallback }: { fallback: ReactNode }) {
  const bridge = useGlBridge();
  if (!bridge) return <>{fallback}</>;
  return (
    <div className="bowl-gl">
      <LayerCanvas>
        <BowlScene />
      </LayerCanvas>
    </div>
  );
}
