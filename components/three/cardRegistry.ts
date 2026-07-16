"use client";

import type { CSSProperties, ReactNode, RefObject } from "react";

/* Module-level registry bridging the DOM tree and the shared R3F canvas.
   Card3D (in the page tree) registers a placeholder + portal anchor +
   content; StageCards (inside the canvas) reads the list with
   useSyncExternalStore and mounts one Card3DObject per entry. A plain
   module store sidesteps React-context bridging across the two
   reconcilers — the only shared state is this list. */

export interface TiltTarget {
  /** target rotations in radians / lift in px, written by pointer handlers */
  rx: number;
  ry: number;
  lift: number;
}

export interface GLCardEntry {
  id: number;
  placeholder: HTMLElement;
  anchor: RefObject<HTMLDivElement | null>;
  content: ReactNode;
  className: string;
  style?: CSSProperties;
  tilt: TiltTarget;
}

let nextId = 1;
const entries = new Map<number, GLCardEntry>();
let snapshot: GLCardEntry[] = [];
const listeners = new Set<() => void>();

function emit() {
  snapshot = Array.from(entries.values());
  listeners.forEach((l) => l());
}

export function registerCard(entry: Omit<GLCardEntry, "id" | "tilt">): number {
  const id = nextId++;
  entries.set(id, { ...entry, id, tilt: { rx: 0, ry: 0, lift: 0 } });
  emit();
  return id;
}

/** Replaces the entry object (new identity) so memoized card objects
    re-render only for the card whose content actually changed; the tilt
    target object is carried over to keep in-flight pointer state. */
export function updateCard(
  id: number,
  patch: Partial<Pick<GLCardEntry, "content" | "className" | "style">>
) {
  const prev = entries.get(id);
  if (!prev) return;
  entries.set(id, { ...prev, ...patch });
  emit();
}

export function unregisterCard(id: number) {
  if (entries.delete(id)) emit();
}

export function subscribeCards(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getCards(): GLCardEntry[] {
  return snapshot;
}
