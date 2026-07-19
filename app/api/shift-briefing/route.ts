import { z } from "zod";
import { callAi } from "@/lib/aiProvider";
import { BRIEFING_SYSTEM } from "@/lib/prompts";
import { enforceRateLimit } from "@/lib/rateLimit";
import { AI_MIN_INTERVAL_MS } from "@/lib/constants";
import { badRequest, isAllowedOrigin, forbidden, unauthorized, occupancyByIdSchema } from "@/lib/apiShared";
import { authorizeStaff } from "@/lib/server/auth";
import { occupancySnapshot, zoneName } from "@/lib/helpers";
import { sanitizeUserText } from "@/lib/logic.js";
import { loadCurrentOccupancy, occupancyUnavailable } from "@/lib/server/occupancy";
import { databaseUnavailable } from "@/lib/server/db";
import { loadRecentIncidents } from "@/lib/server/incidents";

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
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeStaff(request))) return unauthorized();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  const limit = await enforceRateLimit("shift-briefing", request, AI_MIN_INTERVAL_MS["shift-briefing"]);
  if (limit) return limit;

  const recentIncidents = await loadRecentIncidents().catch(() => null);
  if (!recentIncidents) return Response.json({ error: "Unable to load incidents" }, { status: 503 });
  let occupancy: Record<string, number>;
  try {
    occupancy = await loadCurrentOccupancy();
  } catch (error) {
    return occupancyUnavailable(error) ?? databaseUnavailable(error)
      ?? Response.json({ error: "Unable to load occupancy" }, { status: 500 });
  }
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
    const briefing = await callAi(BRIEFING_SYSTEM, userText);
    return Response.json({ briefing, generatedBy: "ai" });
  } catch {
    const busiest = Object.entries(occupancy).sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([zone, percent]) => `${zoneName(zone)} ${Math.round(percent)}%`).join(", ");
    const incidentLines = recent.length
      ? recent.map((incident) => `${incident.severity.toUpperCase()} ${zoneName(incident.zone)}: ${incident.summary}`).join("; ")
      : "No open incidents.";
    return Response.json({ briefing: `Busiest zones: ${busiest}. ${incidentLines}`, generatedBy: "deterministic-fallback" });
  }
}
