import { z } from "zod";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { ZONES, LANG_CODES, isValidZoneId } from "./logic.js";

/* Shared server-side validation pieces for the AI routes. The zone and
   language allowlists come unmodified from lib/logic.js, so client-sent
   state is re-validated with the exact same rules the client used. */

export const ZONE_IDS: string[] = (ZONES as { id: string }[]).map((z) => z.id);
export const LANGUAGES: string[] = Object.keys(LANG_CODES);

export const zoneIdSchema = z
  .string()
  .refine((v) => isValidZoneId(v, ZONE_IDS), { message: "Unknown zone" });

export const languageSchema = z
  .string()
  .refine((v) => LANGUAGES.includes(v), { message: "Unknown language" });

/** Live occupancy keyed by zone id, as the client's store holds it. */
export const occupancyByIdSchema = z.record(z.string(), z.number().min(0).max(100)).refine(
  (o) => ZONE_IDS.every((id) => typeof o[id] === "number"),
  { message: "Occupancy must cover every zone" }
);

export function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400 });
}

export function rateLimited() {
  return Response.json({ error: "Too many requests" }, { status: 429 });
}

/** AI unreachable/failed — the client treats this exactly like the original
    treated a failed direct API call: it fires the offline fallback. */
export function aiUnavailable() {
  return Response.json({ error: "AI unavailable" }, { status: 502 });
}
