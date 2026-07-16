import { z } from "zod";
import { callClaude } from "@/lib/claude";
import { TRIAGE_SYSTEM } from "@/lib/prompts";
import { parseStrictJSON } from "@/lib/parse";
import { allowRequest, clientIp } from "@/lib/rateLimit";
import { badRequest, rateLimited, aiUnavailable, zoneIdSchema } from "@/lib/apiShared";
import { zoneName } from "@/lib/helpers";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText } from "@/lib/logic.js";

const bodySchema = z.object({
  zone: zoneIdSchema,
  text: z.string().min(1).max(500),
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
function validateTriage(obj: TriageRaw) {
  if (!obj || typeof obj !== "object") throw new Error("Triage response is not an object");
  if (typeof obj.severity !== "string" || TRIAGE_SEVERITIES.indexOf(obj.severity) === -1) throw new Error("Bad severity");
  if (typeof obj.category !== "string" || TRIAGE_CATEGORIES.indexOf(obj.category) === -1) throw new Error("Bad category");
  if (typeof obj.recommended_action !== "string" || !obj.recommended_action.trim()) throw new Error("Bad recommended_action");
  if (typeof obj.summary !== "string" || !obj.summary.trim()) throw new Error("Bad summary");
  if (typeof obj.rationale !== "string" || !obj.rationale.trim()) throw new Error("Bad rationale");
  return {
    severity: obj.severity,
    category: obj.category,
    recommendedAction: sanitizeUserText(obj.recommended_action, 300),
    summary: sanitizeUserText(obj.summary, 200),
    rationale: sanitizeUserText(obj.rationale, 300),
  };
}

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  if (!allowRequest("incident-triage", clientIp(request), 3000)) return rateLimited();

  const { zone, text } = parsed.data;
  const clean = sanitizeUserText(text, 500);
  if (!clean) return badRequest("Empty report");

  try {
    const raw = await callClaude(TRIAGE_SYSTEM, "Zone: " + zoneName(zone) + ". Report: " + clean);
    const triage = validateTriage(parseStrictJSON(raw) as TriageRaw);
    return Response.json({ triage });
  } catch {
    return aiUnavailable();
  }
}
