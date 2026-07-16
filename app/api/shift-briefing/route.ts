import { z } from "zod";
import { callClaude } from "@/lib/claude";
import { BRIEFING_SYSTEM } from "@/lib/prompts";
import { allowRequest, clientIp } from "@/lib/rateLimit";
import { badRequest, rateLimited, aiUnavailable, occupancyByIdSchema } from "@/lib/apiShared";
import { occupancySnapshot } from "@/lib/helpers";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText } from "@/lib/logic.js";

const bodySchema = z.object({
  occupancy: occupancyByIdSchema,
  recentIncidents: z
    .array(
      z.object({
        zone: z.string().max(60),
        severity: z.string().max(20),
        summary: z.string().max(200),
        minutesAgo: z.number().min(0).max(100000),
      })
    )
    .max(5),
});

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  if (!allowRequest("shift-briefing", clientIp(request), 5000)) return rateLimited();

  const { occupancy, recentIncidents } = parsed.data;
  const recent = recentIncidents.map((i) => ({
    zone: sanitizeUserText(i.zone, 60),
    severity: sanitizeUserText(i.severity, 20),
    summary: sanitizeUserText(i.summary, 200),
    minutesAgo: Math.round(i.minutesAgo),
  }));

  const userText =
    "Zone occupancy right now (percent full): " + JSON.stringify(occupancySnapshot(occupancy)) +
    ". Recent incidents, newest first: " + JSON.stringify(recent) +
    (recent.length === 0 ? " (no incidents reported this shift)" : "");

  try {
    const briefing = await callClaude(BRIEFING_SYSTEM, userText);
    return Response.json({ briefing });
  } catch {
    return aiUnavailable();
  }
}
