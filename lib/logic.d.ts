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
export function answerSopFromKB(query: string, sop: Record<string, string>): string | null;
export function isDistressSignal(text: string): boolean;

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
