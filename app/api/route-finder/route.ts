import { z } from "zod";
import { callClaude } from "@/lib/claude";
import { ROUTE_SYSTEM } from "@/lib/prompts";
import { allowRequest, clientIp } from "@/lib/rateLimit";
import { badRequest, rateLimited, aiUnavailable, zoneIdSchema, occupancyByIdSchema } from "@/lib/apiShared";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { findRoute, nodeLabel, ROUTE_MODES } from "@/lib/logic.js";

/* The route itself is recomputed server-side from the validated inputs with
   the same pure findRoute() the client used — the AI only ever phrases a
   route this server derived, never client-authored text. */

const bodySchema = z.object({
  from: zoneIdSchema,
  to: zoneIdSchema,
  mode: z.enum(["fastest", "crowd", "wheelchair", "safest", "family"]),
  occupancy: occupancyByIdSchema,
});

interface RouteStep {
  to: string;
  distance: number;
  crowd: number;
  stairs?: boolean;
  lift?: boolean;
}

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  if (!allowRequest("route-finder", clientIp(request), 2500)) return rateLimited();

  const { from, to, mode, occupancy } = parsed.data;
  const result = findRoute(from, to, mode, occupancy);
  if (!result.reachable) return badRequest("No route found");

  const payload = {
    priority: (ROUTE_MODES[mode] || {}).label || mode,
    from: nodeLabel(from),
    to: nodeLabel(to),
    totalDistanceMeters: result.totalDistance,
    totalTimeSeconds: result.totalTimeSec,
    steps: (result.steps as RouteStep[]).map((s) => ({
      to: nodeLabel(s.to),
      distanceMeters: s.distance,
      via: s.lift ? "lift" : s.stairs ? "stairs" : "walkway",
      busy: s.crowd >= 0.65,
    })),
  };

  try {
    const explanation = await callClaude(ROUTE_SYSTEM, JSON.stringify(payload));
    return Response.json({ explanation });
  } catch {
    return aiUnavailable();
  }
}
