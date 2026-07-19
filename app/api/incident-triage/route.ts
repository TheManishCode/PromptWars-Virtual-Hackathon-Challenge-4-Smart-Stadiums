import { z } from "zod";
import { callAi } from "@/lib/aiProvider";
import { TRIAGE_SYSTEM } from "@/lib/prompts";
import { parseStrictJSON } from "@/lib/parse";
import { enforceRateLimit } from "@/lib/rateLimit";
import { AI_MIN_INTERVAL_MS } from "@/lib/constants";
import { badRequest, isAllowedOrigin, forbidden, unauthorized, zoneIdSchema } from "@/lib/apiShared";
import { authorizeStaff, getAuthenticatedAccount } from "@/lib/server/auth";
import { zoneName } from "@/lib/helpers";
import { classifyIncidentFallback, sanitizeUserText } from "@/lib/logic.js";
import { createIncident } from "@/lib/server/incidents";
import type { IncidentInput } from "@/lib/server/incidents";
import { databaseUnavailable } from "@/lib/server/db";
import { loadCurrentOccupancy } from "@/lib/server/occupancy";

const bodySchema = z.object({
  zone: zoneIdSchema,
  text: z.string().min(1).max(500),
  /** Live occupancy of the reported zone, so severity can weigh crowding
      (a spill at 30% is housekeeping; at 90% it's a slip hazard in a crush). */
  zoneOccupancy: z.number().min(0).max(100).optional(),
});

const TRIAGE_SEVERITIES = ["low", "medium", "high", "critical"];
const TRIAGE_CATEGORIES = ["safety", "operations", "medical", "general"];

interface TriageRaw {
  severity?: unknown;
  category?: unknown;
  recommended_action?: unknown;
  summary?: unknown;
  rationale?: unknown;
}

/* Port of the original validateTriage(): reject anything that isn't the
   exact strict-JSON shape the prompt demands, then sanitize the strings. */
function validateTriage(obj: TriageRaw): Omit<IncidentInput, "zoneId"> {
  if (!obj || typeof obj !== "object") throw new Error("Triage response is not an object");
  if (typeof obj.severity !== "string" || TRIAGE_SEVERITIES.indexOf(obj.severity) === -1) throw new Error("Bad severity");
  if (typeof obj.category !== "string" || TRIAGE_CATEGORIES.indexOf(obj.category) === -1) throw new Error("Bad category");
  if (typeof obj.recommended_action !== "string" || !obj.recommended_action.trim()) throw new Error("Bad recommended_action");
  if (typeof obj.summary !== "string" || !obj.summary.trim()) throw new Error("Bad summary");
  if (typeof obj.rationale !== "string" || !obj.rationale.trim()) throw new Error("Bad rationale");
  return {
    severity: obj.severity as IncidentInput["severity"],
    category: obj.category,
    recommendedAction: sanitizeUserText(obj.recommended_action, 300),
    summary: sanitizeUserText(obj.summary, 200),
    rationale: sanitizeUserText(obj.rationale, 300),
  };
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeStaff(request))) return unauthorized();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  const limit = await enforceRateLimit("incident-triage", request, AI_MIN_INTERVAL_MS["incident-triage"]);
  if (limit) return limit;

  const { zone, text } = parsed.data;
  const clean = sanitizeUserText(text, 500);
  if (!clean) return badRequest("Empty report");

  const currentOccupancy = await loadCurrentOccupancy().catch(() => null);
  const occupancyNote = currentOccupancy
    ? " Current occupancy of this zone: " + Math.round(currentOccupancy[zone]) + "% full."
    : " Current occupancy telemetry is unavailable; do not infer it.";

  let triage: ReturnType<typeof validateTriage>;
  try {
    const raw = await callAi(TRIAGE_SYSTEM, "Zone: " + zoneName(zone) + "." + occupancyNote + " Report: " + clean);
    triage = validateTriage(parseStrictJSON(raw) as TriageRaw);
  } catch {
    const fallback = classifyIncidentFallback(clean);
    triage = {
      ...fallback,
      summary: clean.slice(0, 200),
      recommendedAction: ["critical", "high"].includes(fallback.severity)
        ? "Contact dispatch immediately, secure the area, and follow the applicable venue SOP."
        : "Notify dispatch and follow the applicable venue SOP.",
    };
  }

  try {
    const actor = await getAuthenticatedAccount(request);
    if (!actor) return unauthorized();
    const incident = await createIncident(actor.id, { zoneId: zone, ...triage });
    return Response.json({ triage, incident }, { status: 201 });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to persist incident" }, { status: 500 });
  }
}
