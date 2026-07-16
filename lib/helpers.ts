// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { ZONES } from "./logic.js";

export interface Zone {
  id: string;
  name: string;
}

export const ZONE_LIST = ZONES as Zone[];
export const ZONE_IDS: string[] = ZONE_LIST.map((z) => z.id);
export const GATE_IDS = ["gate-a", "gate-b", "gate-c", "gate-d"];

export function zoneName(zoneId: string): string {
  const z = ZONE_LIST.find((zz) => zz.id === zoneId);
  return z ? z.name : zoneId;
}

/** { [zone display name]: percent } — the shape every AI prompt expects. */
export function occupancySnapshot(occupancy: Record<string, number>): Record<string, number> {
  const snap: Record<string, number> = {};
  ZONE_LIST.forEach((z) => {
    snap[z.name] = occupancy[z.id];
  });
  return snap;
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
