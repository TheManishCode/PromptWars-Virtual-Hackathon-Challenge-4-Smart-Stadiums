/* Hand-written declarations for lib/logic.js (the verbatim-ported pure
   business logic). TypeScript prefers this .d.ts over the .js file, so
   every import of "./logic.js" is fully type-checked — no @ts-ignore. */

export interface Zone {
  id: string;
  name: string;
}

export interface StadiumGate {
  id: string;
  name: string;
  location: string;
  accessible: boolean;
  notes: string;
}

export interface StadiumKB {
  venue: string;
  gates: StadiumGate[];
  transport: { shuttle: string; metro: string; rideshare: string };
  accessibility: string;
  sustainability: string[];
  amenities: string;
  guest_services: string;
  security: string;
}

export const STADIUM_KB: StadiumKB;
export const ZONES: Zone[];
export const SOP_KB: Record<string, string>;
export const LANG_CODES: Record<string, string>;
export const FALLBACK_I18N: Record<string, Record<string, string>>;
export const PAGE_I18N_STATIC: Record<string, Record<string, string>>;

export type OccupancyLevel = "low" | "normal" | "elevated" | "critical";
export function occupancyStatus(percent: number): { level: OccupancyLevel; label: string };

export function classifyIncidentFallback(text: string): {
  severity: "unknown" | "low" | "medium" | "high" | "critical";
  category: string;
  rationale: string;
};

export function sanitizeUserText(input: unknown, maxLength?: number): string;
export function isValidZoneId(zoneId: string, knownZoneIds: string[]): boolean;
export function isValidVolunteerId(id: string): boolean;
export function parseLanguageList(raw: string): string[];

export function detectCluster(
  incidents: Array<{ zoneId?: string; timestampMs?: number }>,
  zoneId: string,
  referenceTimeMs: number,
  windowMinutes?: number,
  threshold?: number
): boolean;

export function answerFromKBFallback(query: string, kb: StadiumKB, language: string): string;

export interface RouteNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface RouteEdge {
  id: string;
  from: string;
  to: string;
  distance: number;
  timeSec: number;
  wheelchair: boolean;
  stairs: boolean;
  lift: boolean;
  crowdBias: number;
  lighting: "good" | "poor";
  hazard: number;
  width: "wide" | "narrow";
}

export interface RouteModeProfile {
  label: string;
  requireWheelchair: boolean;
  crowdWeight: number;
  safetyWeight: number;
  stairsPenalty: number;
}

export const ROUTE_NODES: RouteNode[];
export const ROUTE_EDGES: RouteEdge[];
export const ROUTE_MODES: Record<string, RouteModeProfile>;

export function nodeLabel(zoneId: string): string;
export function edgeCrowdFraction(edge: RouteEdge, occupancyByZone: Record<string, number>): number;
export function edgeCost(edge: RouteEdge, mode: string, occupancyByZone: Record<string, number>): number;

export interface RouteStep {
  from: string;
  to: string;
  distance: number;
  timeSec: number;
  stairs: boolean;
  lift: boolean;
  wheelchair: boolean;
  crowd: number;
}

export interface RouteResult {
  reachable: boolean;
  mode: string;
  path: string[];
  steps: RouteStep[];
  totalDistance: number;
  totalTimeSec: number;
}

export function findRoute(
  startId: string,
  endId: string,
  mode: string,
  occupancyByZone: Record<string, number>
): RouteResult;

export function describeRoute(routeResult: RouteResult): string[];
export function estimateConcessionWaitMinutes(percent: number): number;
export function predictTransportRisk(
  shuttleMins: number,
  avgGateOccupancy: number
): { level: "normal" | "elevated" | "critical"; message: string };

export interface EvacuationPlan {
  generated: boolean;
  criticalZones: Array<{ id: string; name: string; pct: number }>;
  recommendedExit: { id: string; name: string; pct: number } | null;
  lines: string[];
}

export function draftEvacuationPlan(
  occupancyByZone: Record<string, number>,
  zones: Zone[]
): EvacuationPlan;
