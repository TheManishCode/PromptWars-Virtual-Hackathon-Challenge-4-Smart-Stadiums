import { z } from "zod";
import { callClaude } from "@/lib/claude";
import { buildFanSystemPrompt } from "@/lib/prompts";
import { allowRequest, clientIp } from "@/lib/rateLimit";
import { badRequest, rateLimited, aiUnavailable, zoneIdSchema, languageSchema, occupancyByIdSchema } from "@/lib/apiShared";
import { zoneName, occupancySnapshot } from "@/lib/helpers";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText } from "@/lib/logic.js";

const bodySchema = z.object({
  message: z.string().min(1).max(500),
  zone: zoneIdSchema,
  language: languageSchema,
  simpleLanguage: z.boolean(),
  occupancy: occupancyByIdSchema,
});

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  if (!allowRequest("fan-chat", clientIp(request), 2500)) return rateLimited();

  const { message, zone, language, simpleLanguage, occupancy } = parsed.data;
  const text = sanitizeUserText(message, 500);
  if (!text) return badRequest("Empty message");

  const system = buildFanSystemPrompt(zoneName(zone), occupancySnapshot(occupancy), language, simpleLanguage);
  try {
    const reply = await callClaude(system, text);
    return Response.json({ reply });
  } catch {
    return aiUnavailable();
  }
}
