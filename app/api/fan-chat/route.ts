import { z } from "zod";
import { callAi } from "@/lib/aiProvider";
import { buildFanSystemPrompt } from "@/lib/prompts";
import { enforceRateLimit } from "@/lib/rateLimit";
import { AI_MIN_INTERVAL_MS } from "@/lib/constants";
import { badRequest, isAllowedOrigin, forbidden, zoneIdSchema, languageSchema, occupancyByIdSchema } from "@/lib/apiShared";
import { zoneName, occupancySnapshot } from "@/lib/helpers";
import { answerFromKBFallback, sanitizeUserText, STADIUM_KB } from "@/lib/logic.js";
import { loadCurrentOccupancy, occupancyUnavailable } from "@/lib/server/occupancy";
import { databaseUnavailable } from "@/lib/server/db";
import { loadFanAdvisories } from "@/lib/server/advisories";

const bodySchema = z.object({
  message: z.string().min(1).max(500),
  zone: zoneIdSchema,
  language: languageSchema,
  simpleLanguage: z.boolean(),
  occupancy: occupancyByIdSchema,
  /** Last few turns, so the assistant can hold an actual conversation. */
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(500) }))
    .max(8)
    .optional(),
  /** Compact live snapshot (match, advisories, incidents, shuttle, weather)
      — every string is re-sanitized server-side before reaching the model. */
  context: z
    .object({
      shuttleMins: z.number().min(0).max(600).optional(),
      weather: z.string().max(60).optional(),
      match: z.string().max(140).optional(),
      advisories: z.array(z.string().max(160)).max(3).optional(),
      openIncidents: z.array(z.string().max(200)).max(5).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  const limit = await enforceRateLimit("fan-chat", request, AI_MIN_INTERVAL_MS["fan-chat"]);
  if (limit) return limit;

  const { message, zone, language, simpleLanguage, history, context } = parsed.data;
  let occupancy: Record<string, number>;
  try {
    occupancy = await loadCurrentOccupancy();
  } catch (error) {
    return occupancyUnavailable(error) ?? databaseUnavailable(error)
      ?? Response.json({ error: "Unable to load occupancy" }, { status: 500 });
  }
  const text = sanitizeUserText(message, 500);
  if (!text) return badRequest("Empty message");

  let liveContext: string | undefined;
  try {
    const activeAdvisories = await loadFanAdvisories(zone, language);
    liveContext = JSON.stringify({
      ...(context?.match ? { match: sanitizeUserText(context.match, 140) } : {}),
      ...(context?.weather ? { weather: sanitizeUserText(context.weather, 60) } : {}),
      ...(context?.shuttleMins != null ? { nextShuttleMinutes: Math.round(context.shuttleMins) } : {}),
      ...(activeAdvisories.length ? { activeAdvisories } : {}),
    });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to load advisories" }, { status: 500 });
  }

  // The provider chain takes (system, userText) — render the recent turns
  // into the user text so any provider gets the same conversation view.
  let userText = text;
  if (history?.length) {
    const turns = history
      .map((h) => (h.role === "user" ? "Fan: " : "Assistant: ") + sanitizeUserText(h.text, 500))
      .join("\n");
    userText = "Conversation so far:\n" + turns + "\n\nFan's new message: " + text;
  }

  const system = buildFanSystemPrompt(zoneName(zone), occupancySnapshot(occupancy), language, simpleLanguage, liveContext);
  try {
    const reply = await callAi(system, userText);
    return Response.json({ reply, generatedBy: "ai" });
  } catch {
    return Response.json({ reply: answerFromKBFallback(text, STADIUM_KB, language), generatedBy: "deterministic-fallback" });
  }
}
