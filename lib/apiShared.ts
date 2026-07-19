import { z } from "zod";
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

/** Exact-origin gate for every browser mutation. PUBLIC_APP_ORIGIN avoids
 * trusting proxy-controlled Host headers in production. Header-authenticated
 * bootstrap/maintenance automation may omit Origin. */
export function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    if (process.env.NODE_ENV !== "production") return true;
    return request.headers.has("x-ops-key") || request.headers.has("x-maintenance-secret")
      || request.headers.has("x-occupancy-secret");
  }
  if (origin === "null" || request.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    const expected = process.env.PUBLIC_APP_ORIGIN
      ? new URL(process.env.PUBLIC_APP_ORIGIN).origin
      : new URL(request.url).origin;
    return new URL(origin).origin === expected;
  } catch {
    return false;
  }
}

export function forbidden() {
  return Response.json({ error: "Cross-origin requests are not allowed" }, { status: 403 });
}

export function unauthorized() {
  return Response.json({ error: "Authentication required" }, { status: 401 });
}

export function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400 });
}

export function rateLimited() {
  return Response.json({ error: "Too many requests" }, { status: 429 });
}

export function serviceUnavailable(message = "Service temporarily unavailable") {
  return Response.json({ error: message }, { status: 503 });
}

export function privateJson(data: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("cache-control", "no-store");
  headers.set("vary", "Cookie");
  return Response.json(data, { ...init, headers });
}

/** AI unreachable/failed — the client treats this exactly like the original
    treated a failed direct API call: it fires the offline fallback. */
export function aiUnavailable() {
  return Response.json({ error: "AI unavailable" }, { status: 502 });
}
