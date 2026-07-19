"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useStore } from "@/lib/store";
import { BOWL_ORDER, ZONE_COLORS_HEX } from "@/lib/bowl";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { occupancyStatus } from "@/lib/logic.js";
import { useReducedMotion } from "@/hooks/useMediaFlags";

/* The whole site lives inside one procedural floodlit stadium. This fixed
   full-viewport canvas renders it once; the camera flies a continuous path
   through the bowl as the page scrolls, so every section is a different
   place in the same 3D world rather than a flat page with a 3D backdrop.

   Perf/a11y contract (do not break):
   - mounted client-only (AppShell is ssr:false), never SSR'd
   - prefers-reduced-motion -> single static frame, no animation loop
   - WebGL unavailable -> quiet gradient poster instead of a crash
   - DPR capped, low-power GL, basic materials only, no shadows/postFX
   - all per-frame mutation lives in refs (rendering stays pure) */

const VOLT = "#C8F03F";
const INK = "#EEF3EF";

/** Deterministic PRNG (mulberry32): render-pure, identical on every mount. */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- pitch ---------------- */

function Pitch() {
  const lines = useMemo(() => {
    const pts: number[] = [];
    const push = (x1: number, z1: number, x2: number, z2: number) => {
      pts.push(x1, 0.012, z1, x2, 0.012, z2);
    };
    const W = 10.4;
    const H = 6.8;
    const hw = W / 2;
    const hh = H / 2;
    // touchlines + goal lines
    push(-hw, -hh, hw, -hh);
    push(-hw, hh, hw, hh);
    push(-hw, -hh, -hw, hh);
    push(hw, -hh, hw, hh);
    // halfway line
    push(0, -hh, 0, hh);
    // centre circle
    const R = 1.05;
    const SEG = 48;
    for (let i = 0; i < SEG; i++) {
      const a1 = (i / SEG) * Math.PI * 2;
      const a2 = ((i + 1) / SEG) * Math.PI * 2;
      push(Math.cos(a1) * R, Math.sin(a1) * R, Math.cos(a2) * R, Math.sin(a2) * R);
    }
    // penalty boxes
    const bw = 1.85;
    const bh = 3.3;
    for (const side of [-1, 1]) {
      const gx = side * hw;
      const bx = side * (hw - bw);
      push(gx, -bh / 2, bx, -bh / 2);
      push(gx, bh / 2, bx, bh / 2);
      push(bx, -bh / 2, bx, bh / 2);
    }
    return new Float32Array(pts);
  }, []);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[11.6, 7.9]} />
        <meshBasicMaterial color="#0D1C12" />
      </mesh>
      {/* mown stripes */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-4.35 + i * 1.74, 0.006, 0]}>
          <planeGeometry args={[0.87, 7.9]} />
          <meshBasicMaterial color="#102313" transparent opacity={0.5} />
        </mesh>
      ))}
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[lines, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={INK} transparent opacity={0.32} />
      </lineSegments>
    </group>
  );
}

/* ---------------- bowl of stands ---------------- */

const TIERS = [
  { rx: 8.4, rz: 5.9, y: 0.55, scale: 1 },
  { rx: 9.3, rz: 6.7, y: 1.35, scale: 1.06 },
  { rx: 10.2, rz: 7.5, y: 2.2, scale: 1.12 },
];
const SEGS = 72;
const STAND_COUNT = TIERS.length * SEGS;

function Stands() {
  const ref = useRef<THREE.InstancedMesh>(null);

  const { matrices, colors } = useMemo(() => {
    const rand = mulberry32(1930);
    const dummy = new THREE.Object3D();
    const matrices: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    const dark = new THREE.Color("#131B15");
    const lit = new THREE.Color("#2A3A22");
    const voltish = new THREE.Color("#5A6E2B");
    for (const tier of TIERS) {
      for (let s = 0; s < SEGS; s++) {
        const a = (s / SEGS) * Math.PI * 2;
        const x = Math.cos(a) * tier.rx;
        const z = Math.sin(a) * tier.rz;
        dummy.position.set(x, tier.y, z);
        dummy.lookAt(0, tier.y, 0);
        dummy.scale.setScalar(tier.scale);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
        const r = rand();
        colors.push(r > 0.92 ? voltish : r > 0.62 ? lit : dark);
      }
    }
    return { matrices, colors };
  }, []);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, colors[i]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [matrices, colors]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, STAND_COUNT]}>
      <boxGeometry args={[0.72, 0.5, 0.34]} />
      <meshBasicMaterial />
    </instancedMesh>
  );
}

/* ---------------- live occupancy halo ----------------
   Eight arc segments between pitch and stands, one per venue zone in
   BOWL_ORDER, colored by the same status scale as the DOM readouts.
   This is the LivePulse section's data made physical. */

function ZoneHalo() {
  const occupancy = useStore((s) => s.occupancy);
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);

  useEffect(() => {
    BOWL_ORDER.forEach((zoneId, i) => {
      const mat = mats.current[i];
      if (!mat) return;
      const status = occupancyStatus(occupancy[zoneId] ?? 0) as { level: string };
      mat.color.set(ZONE_COLORS_HEX[status.level] ?? ZONE_COLORS_HEX.low);
    });
  }, [occupancy]);

  return (
    <group scale={[1.18, 1, 0.86]} rotation={[0, Math.PI / 8, 0]}>
      {BOWL_ORDER.map((zoneId, i) => {
        const theta = (i / BOWL_ORDER.length) * Math.PI * 2;
        const span = (Math.PI * 2) / BOWL_ORDER.length - 0.09;
        return (
          <mesh key={zoneId} rotation={[-Math.PI / 2, 0, theta]} position={[0, 0.03, 0]}>
            <ringGeometry args={[6.15, 6.55, 24, 1, 0, span]} />
            <meshBasicMaterial
              ref={(m) => {
                mats.current[i] = m;
              }}
              transparent
              opacity={0.5}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/* ---------------- crowd flashbulbs ---------------- */

const FLASH_COUNT = 90;

function Flashbulbs({ animate }: { animate: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const beat = useRef(0);
  const alphas = useRef(new Float32Array(FLASH_COUNT));

  const positions = useMemo(() => {
    const rand = mulberry32(2026);
    const positions = new Float32Array(FLASH_COUNT * 3);
    for (let i = 0; i < FLASH_COUNT; i++) {
      const a = rand() * Math.PI * 2;
      const t = TIERS[Math.floor(rand() * TIERS.length)];
      positions[i * 3] = Math.cos(a) * t.rx;
      positions[i * 3 + 1] = t.y + 0.35;
      positions[i * 3 + 2] = Math.sin(a) * t.rz;
    }
    return positions;
  }, []);

  const colorAttr = useMemo(() => new Float32Array(FLASH_COUNT * 3), []);

  useFrame((state, delta) => {
    if (!animate || !ref.current) return;
    beat.current -= delta;
    if (beat.current <= 0) {
      beat.current = 0.14;
      for (let k = 0; k < 2; k++) {
        alphas.current[Math.floor(state.clock.elapsedTime * 997 + k * 37) % FLASH_COUNT] = 1;
      }
    }
    const attr = ref.current.geometry.attributes.color;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < FLASH_COUNT; i++) {
      alphas.current[i] *= 0.9;
      const v = alphas.current[i];
      arr[i * 3] = v;
      arr[i * 3 + 1] = v;
      arr[i * 3 + 2] = v * 0.92;
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colorAttr, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.14} vertexColors transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/* ---------------- floodlights ---------------- */

const MAST_POS: [number, number][] = [
  [8.6, 6.2],
  [-8.6, 6.2],
  [8.6, -6.2],
  [-8.6, -6.2],
];

function Floodlights() {
  const beams = useMemo(
    () =>
      MAST_POS.map(([x, z]) => {
        const head = new THREE.Vector3(x * 0.92, 4.6, z * 0.92);
        const dir = new THREE.Vector3(0, 0, 0).sub(head);
        const len = dir.length();
        const mid = head.clone().add(dir.clone().multiplyScalar(0.5));
        const quat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, -1, 0),
          dir.clone().normalize()
        );
        return { x, z, head, mid, len, quat };
      }),
    []
  );

  return (
    <group>
      {beams.map(({ x, z, head, mid, len, quat }, i) => (
        <group key={i}>
          <mesh position={[x * 0.92, 2.3, z * 0.92]}>
            <cylinderGeometry args={[0.05, 0.07, 4.6, 6]} />
            <meshBasicMaterial color="#1A231D" />
          </mesh>
          <mesh position={head.toArray()}>
            <boxGeometry args={[0.55, 0.3, 0.18]} />
            <meshBasicMaterial color="#F2F7E9" />
          </mesh>
          {/* fake volumetric beam */}
          <mesh position={mid.toArray()} quaternion={quat}>
            <coneGeometry args={[2.4, len, 20, 1, true]} />
            <meshBasicMaterial
              color="#E9F5CE"
              transparent
              opacity={0.05}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---------------- ball + atmosphere ---------------- */

function Ball({ animate }: { animate: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    if (!animate || !ref.current) return;
    ref.current.rotation.y += delta * 0.4;
    ref.current.rotation.x += delta * 0.16;
    ref.current.position.y = 1.55 + Math.sin(state.clock.elapsedTime * 0.8) * 0.18;
  });
  return (
    <group ref={ref} position={[2.6, 1.55, 1.4]}>
      <mesh>
        <icosahedronGeometry args={[0.62, 1]} />
        <meshBasicMaterial color={VOLT} wireframe transparent opacity={0.75} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.58, 1]} />
        <meshBasicMaterial color="#0C120F" transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

const PARTICLE_COUNT = 260;

function Atmosphere({ animate }: { animate: boolean }) {
  const ref = useRef<THREE.Points>(null);

  const { positions, colors, speeds } = useMemo(() => {
    const rand = mulberry32(1994);
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const sp = new Float32Array(PARTICLE_COUNT);
    const faint = new THREE.Color("#3A4A38");
    const volt = new THREE.Color(VOLT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      positions[i * 3] = (rand() - 0.5) * 26;
      positions[i * 3 + 1] = rand() * 10;
      positions[i * 3 + 2] = (rand() - 0.5) * 19;
      const c = rand() > 0.88 ? volt : faint;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      sp[i] = 0.08 + rand() * 0.25;
    }
    return { positions, colors, speeds: sp };
  }, []);

  useFrame((_, delta) => {
    if (!animate || !ref.current) return;
    const pos = ref.current.geometry.attributes.position;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      arr[i * 3 + 1] += speeds[i] * delta;
      if (arr[i * 3 + 1] > 10) arr[i * 3 + 1] = 0;
    }
    pos.needsUpdate = true;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.06} vertexColors transparent opacity={0.55} sizeAttenuation depthWrite={false} />
    </points>
  );
}

/* ---------------- scroll-driven camera path ----------------
   Each waypoint is anchored to a section id. Section offsets are measured
   from the DOM (and re-measured on resize), then the camera piecewise-lerps
   between poses as scrollY passes each anchor. Reading scrollY inside the
   rAF loop is deliberate: no scroll listeners, no React state per frame. */

type Pose = { pos: [number, number, number]; look: [number, number, number] };

const PATH: { id: string; pose: Pose }[] = [
  { id: "hero", pose: { pos: [0, 8.2, 15.5], look: [0, 0.8, 0] } },
  { id: "scores", pose: { pos: [4.8, 4.4, 11.6], look: [0, 0.8, 0] } },
  { id: "gates", pose: { pos: [-6.8, 2.7, 9.6], look: [0, 0.7, 0] } },
  { id: "pulse", pose: { pos: [0.001, 15.2, 2.6], look: [0, 0, 0] } },
  { id: "players", pose: { pos: [2.4, 1.4, 6.4], look: [-1.6, 1.1, 0] } },
  { id: "teams", pose: { pos: [-4.6, 1.8, -7.4], look: [0, 1.2, 0] } },
  { id: "groups", pose: { pos: [0.001, 5.6, -13.6], look: [0, 0.8, 0] } },
  { id: "tickets", pose: { pos: [7.6, 2.4, -9.2], look: [0, 2.2, 0] } },
  { id: "news", pose: { pos: [10.6, 3.4, -3.2], look: [0, 1.6, 0] } },
  { id: "history", pose: { pos: [8.2, 5.8, 6.0], look: [0, 0.6, 0] } },
  { id: "fan", pose: { pos: [0.001, 3.2, 12.8], look: [0, 1.4, 0] } },
  { id: "volunteers", pose: { pos: [-7.4, 4.6, 8.2], look: [0, 0.6, 0] } },
  { id: "ops", pose: { pos: [-9.8, 7.4, 0.001], look: [0, 0.2, 0] } },
];

function CameraRig({ animate }: { animate: boolean }) {
  const { camera, pointer } = useThree();
  const anchors = useRef<number[]>([]);
  const look = useRef(new THREE.Vector3(...PATH[0].pose.look));
  const target = useRef(new THREE.Vector3(...PATH[0].pose.pos));

  useEffect(() => {
    const measure = () => {
      anchors.current = PATH.map(({ id }) => {
        const el = document.getElementById(id);
        // Anchor = point where the section fills the viewport.
        return el ? el.offsetTop - window.innerHeight * 0.25 : 0;
      });
    };
    measure();
    window.addEventListener("resize", measure);

    // Several sections load their content asynchronously (fetched card
    // grids, live scores) well after mount — a section can still be growing
    // seconds later, which silently miscalibrates every anchor after it. A
    // fixed-delay re-measure can't know when that settles, so watch actual
    // layout size instead and re-measure (debounced) whenever it changes.
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const resizeObserver = new ResizeObserver(() => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(measure, 150);
    });
    resizeObserver.observe(document.body);

    return () => {
      window.removeEventListener("resize", measure);
      if (debounce) clearTimeout(debounce);
      resizeObserver.disconnect();
    };
  }, []);

  useFrame(() => {
    if (!animate) return;
    const y = window.scrollY;
    const a = anchors.current;
    if (a.length < 2) return;

    // Find the active segment and its local progress.
    let i = 0;
    while (i < a.length - 2 && y >= a[i + 1]) i++;
    const span = Math.max(1, a[i + 1] - a[i]);
    const t = THREE.MathUtils.clamp((y - a[i]) / span, 0, 1);
    // easeInOut per segment so the camera settles at each section.
    const e = t * t * (3 - 2 * t);

    const from = PATH[i].pose;
    const to = PATH[Math.min(i + 1, PATH.length - 1)].pose;

    target.current.set(
      THREE.MathUtils.lerp(from.pos[0], to.pos[0], e) + pointer.x * 0.6,
      THREE.MathUtils.lerp(from.pos[1], to.pos[1], e) - pointer.y * 0.3,
      THREE.MathUtils.lerp(from.pos[2], to.pos[2], e)
    );
    camera.position.lerp(target.current, 0.07);

    look.current.set(
      THREE.MathUtils.lerp(from.look[0], to.look[0], e),
      THREE.MathUtils.lerp(from.look[1], to.look[1], e),
      THREE.MathUtils.lerp(from.look[2], to.look[2], e)
    );
    camera.lookAt(look.current);
  });

  return null;
}

/* ---------------- root ---------------- */

/* True only when hardware-accelerated WebGL is present. Software renderers
   (SwiftShader/llvmpipe — VMs, remote desktops, GPU-blocklisted machines)
   technically "support" WebGL but run this scene at seconds per frame, so
   they get the poster fallback instead of a frozen page. */
function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return false;
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "";
    return !/swiftshader|llvmpipe|software/i.test(renderer);
  } catch {
    return false;
  }
}

export function WorldCanvas() {
  const reducedMotion = useReducedMotion();
  // Client-only component (mounted with ssr:false), so WebGL support can be
  // probed once at first render — same pattern as the speech-support probe.
  const [gl] = useState(() => typeof document !== "undefined" && webglAvailable());
  // ?static3d freezes the world to a single frame — for screenshot tooling
  // and e2e runs, same rendering path as prefers-reduced-motion.
  const [staticMode] = useState(
    () => typeof location !== "undefined" && new URLSearchParams(location.search).has("static3d")
  );

  // Poster fallback: no WebGL -> quiet gradient backdrop.
  if (!gl) {
    return (
      <div
        className="fixed inset-0 z-0"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(90% 70% at 50% 20%, #0D1C12 0%, #060907 65%)",
        }}
      />
    );
  }

  const animate = !reducedMotion && !staticMode;

  return (
    <div className="fixed inset-0 z-0" aria-hidden="true">
      <Canvas
        frameloop={animate ? "always" : "demand"}
        dpr={[1, 1.75]}
        camera={{ position: PATH[0].pose.pos, fov: 40 }}
        gl={{ antialias: false, alpha: true, powerPreference: "low-power" }}
        style={{ pointerEvents: "none" }}
        eventSource={typeof document !== "undefined" ? document.body : undefined}
      >
        <CameraRig animate={animate} />
        <Pitch />
        <Stands />
        <ZoneHalo />
        <Flashbulbs animate={animate} />
        <Floodlights />
        <Ball animate={animate} />
        <Atmosphere animate={animate} />
        <fog attach="fog" args={["#060907", 18, 34]} />
      </Canvas>
    </div>
  );
}
