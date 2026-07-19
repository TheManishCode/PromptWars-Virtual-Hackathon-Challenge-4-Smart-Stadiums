import { z } from "zod";
import { database, databaseUnavailable } from "@/lib/server/db";
import { enforceRateLimit } from "@/lib/rateLimit";
import { findIndoorRoute, gateNodesFromStored, loadNavigationGraph, routeOutdoors } from "@/lib/server/navigation";
import { loadCurrentOccupancy, occupancyUnavailable } from "@/lib/server/occupancy";

const schema = z.object({
  venueId: z.string().uuid(),
  from: z.union([z.object({ nodeId: z.string().min(1).max(100) }), z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })]),
  toNodeId: z.string().min(1).max(100).nullable().default(null),
  mode: z.enum(["fastest", "wheelchair", "least-crowded"]).default("fastest"),
});

export async function POST(request: Request) {
  const limited = await enforceRateLimit("navigation-route", request, 1_000); if (limited) return limited;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid route request" }, { status: 400 });
  try {
    const venues = await database()< { latitude: number | null; longitude: number | null; gates: unknown }[]>`select latitude, longitude, gates from venues where id = ${parsed.data.venueId} limit 1`;
    const venue = venues[0]; if (!venue || venue.latitude == null || venue.longitude == null) return Response.json({ error: "Venue coordinates unavailable" }, { status: 409 });
    const graph = await loadNavigationGraph(parsed.data.venueId);
    const nodes = [...graph.nodes, ...gateNodesFromStored(parsed.data.venueId, venue.gates)];
    const occupancy = parsed.data.mode === "least-crowded" ? await loadCurrentOccupancy() : {};
    if ("nodeId" in parsed.data.from) {
      if (!parsed.data.toNodeId) return Response.json({ error: "Choose a destination" }, { status: 400 });
      const indoor = findIndoorRoute(nodes, graph.edges, parsed.data.from.nodeId, parsed.data.toNodeId, parsed.data.mode, occupancy);
      return indoor ? Response.json({ ...indoor, provider: "surveyed-venue-graph", dataQuality: indoor.geometryQuality === "surveyed-polyline" ? "surveyed" : "directions-only" }) : Response.json({ error: "No accessible indoor route is published" }, { status: 409 });
    }
    const destination = parsed.data.toNodeId ? nodes.find((node) => node.id === parsed.data.toNodeId) : null;
    const entrances = nodes.filter((node) => node.kind === "entrance" && node.latitude != null && node.longitude != null && (parsed.data.mode !== "wheelchair" || node.accessible));
    const entry = destination && entrances.length ? nearest(entrances, destination.latitude ?? venue.latitude, destination.longitude ?? venue.longitude) : null;
    const target: [number, number] = entry ? [entry.longitude!, entry.latitude!] : [destination?.longitude ?? venue.longitude, destination?.latitude ?? venue.latitude];
    const outdoor = await routeOutdoors([parsed.data.from.longitude, parsed.data.from.latitude], target, parsed.data.mode);
    const indoor = entry && destination ? findIndoorRoute(nodes, graph.edges, entry.id, destination.id, parsed.data.mode, occupancy) : null;
    const hasIndoorGeometry = indoor?.geometryQuality === "surveyed-polyline";
    return Response.json({ distanceM: outdoor.distanceM + (indoor?.distanceM ?? 0), durationSeconds: outdoor.durationSeconds, coordinates: [...outdoor.coordinates, ...(hasIndoorGeometry ? indoor.coordinates : [])], steps: [...outdoor.steps, ...(indoor?.steps ?? [])], provider: "OpenStreetMap + Valhalla + surveyed venue graph", dataQuality: indoor ? (hasIndoorGeometry ? "hybrid" : "outdoor-plus-indoor-directions") : "outdoor-only" });
  } catch (error) { return occupancyUnavailable(error) ?? databaseUnavailable(error) ?? Response.json({ error: "Route unavailable" }, { status: 502 }); }
}

function nearest<T extends { latitude: number | null; longitude: number | null }>(nodes: T[], lat: number, lon: number): T { return nodes.reduce((best, node) => Math.hypot((node.latitude ?? lat) - lat, (node.longitude ?? lon) - lon) < Math.hypot((best.latitude ?? lat) - lat, (best.longitude ?? lon) - lon) ? node : best); }
