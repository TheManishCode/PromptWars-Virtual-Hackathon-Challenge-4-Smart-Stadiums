import { z } from "zod";
import { callAi } from "@/lib/aiProvider";
import { ROUTE_SYSTEM } from "@/lib/prompts";
import { enforceRateLimit } from "@/lib/rateLimit";
import { AI_MIN_INTERVAL_MS } from "@/lib/constants";
import { badRequest, isAllowedOrigin, forbidden, zoneIdSchema, occupancyByIdSchema } from "@/lib/apiShared";
import { describeRoute, findRoute, nodeLabel, ROUTE_MODES } from "@/lib/logic.js";
import { loadCurrentOccupancy, occupancyUnavailable } from "@/lib/server/occupancy";
import { databaseUnavailable } from "@/lib/server/db";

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
  if (!isAllowedOrigin(request)) return forbidden();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  const limit = await enforceRateLimit("route-finder", request, AI_MIN_INTERVAL_MS["route-finder"]);
  if (limit) return limit;

  const { from, to, mode } = parsed.data;
  let occupancy: Record<string, number>;
  try {
    occupancy = await loadCurrentOccupancy();
  } catch (error) {
    return occupancyUnavailable(error) ?? databaseUnavailable(error)
      ?? Response.json({ error: "Unable to load occupancy" }, { status: 500 });
  }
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
    const explanation = await callAi(ROUTE_SYSTEM, JSON.stringify(payload));
    return Response.json({ explanation, generatedBy: "ai" });
  } catch {
    return Response.json({ explanation: describeRoute(result).join("\n"), generatedBy: "deterministic-fallback" });
  }
}
