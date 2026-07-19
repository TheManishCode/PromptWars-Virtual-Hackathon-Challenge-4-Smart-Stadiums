import "server-only";
import { database } from "./db";
import { exactRouteCoordinates } from "../navigationGeometry";
export { gateNodesFromStored } from "../navigationGeometry";

export type NavigationMode = "fastest" | "wheelchair" | "least-crowded";
export interface NavigationNode { id: string; label: string; kind: string; latitude: number | null; longitude: number | null; level: string | null; accessible: boolean; metadata: Record<string, unknown>; }
export interface NavigationEdge { id: string; fromNodeId: string; toNodeId: string; distanceM: number; bidirectional: boolean; accessible: boolean; stairs: boolean; indoor: boolean; status: string; geometryGeojson: GeoJSON.LineString | null; metadata: Record<string, unknown>; }

export async function loadNavigationGraph(venueId: string) {
  const sql = database();
  const nodes = await sql<NavigationNode[]>`
    select id, label, kind, latitude, longitude, level, accessible, metadata
    from venue_nodes where venue_id = ${venueId} order by kind, label`;
  const edges = await sql<NavigationEdge[]>`
    select id, from_node_id as "fromNodeId", to_node_id as "toNodeId",
      distance_m::float8 as "distanceM", bidirectional, accessible, stairs, indoor,
      status, geometry_geojson as "geometryGeojson", metadata
    from venue_edges where venue_id = ${venueId}`;
  return { nodes, edges };
}

export function findIndoorRoute(nodes: NavigationNode[], edges: NavigationEdge[], fromId: string, toId: string, mode: NavigationMode, occupancy: Record<string, number> = {}) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  if (!byId.has(fromId) || !byId.has(toId)) return null;
  const adjacency = new Map<string, { edge: NavigationEdge; next: string }[]>();
  for (const edge of edges) {
    if (edge.status === "closed" || (mode === "wheelchair" && (!edge.accessible || edge.stairs))) continue;
    const forward = adjacency.get(edge.fromNodeId) ?? [];
    forward.push({ edge, next: edge.toNodeId }); adjacency.set(edge.fromNodeId, forward);
    if (edge.bidirectional) { const reverse = adjacency.get(edge.toNodeId) ?? []; reverse.push({ edge, next: edge.fromNodeId }); adjacency.set(edge.toNodeId, reverse); }
  }
  const distance = new Map<string, number>([[fromId, 0]]);
  const previous = new Map<string, { nodeId: string; edge: NavigationEdge }>();
  const open = new Set([fromId]);
  while (open.size) {
    const current = [...open].reduce((best, id) => (distance.get(id) ?? Infinity) < (distance.get(best) ?? Infinity) ? id : best);
    if (current === toId) break;
    open.delete(current);
    for (const { edge, next } of adjacency.get(current) ?? []) {
      const zoneId = typeof edge.metadata?.zoneId === "string" ? edge.metadata.zoneId : "";
      const liveCrowdFactor = zoneId && Number.isFinite(occupancy[zoneId]) ? 1 + occupancy[zoneId] / 50 : 1;
      const crowdFactor = mode === "least-crowded" ? liveCrowdFactor : 1;
      const restricted = edge.status === "restricted" ? 3 : 1;
      const cost = (distance.get(current) ?? Infinity) + edge.distanceM * Math.max(1, crowdFactor) * restricted;
      if (cost < (distance.get(next) ?? Infinity)) { distance.set(next, cost); previous.set(next, { nodeId: current, edge }); open.add(next); }
    }
  }
  if (!distance.has(toId)) return null;
  const nodeIds = [toId]; const usedEdges: NavigationEdge[] = [];
  for (let cursor = toId; cursor !== fromId;) { const prev = previous.get(cursor); if (!prev) return null; usedEdges.unshift(prev.edge); cursor = prev.nodeId; nodeIds.unshift(cursor); }
  const exactCoordinates = exactRouteCoordinates(nodeIds, usedEdges);
  const coordinates = exactCoordinates ?? [];
  return {
    distanceM: usedEdges.reduce((sum, edge) => sum + edge.distanceM, 0),
    coordinates,
    geometryQuality: exactCoordinates ? "surveyed-polyline" as const : "unavailable" as const,
    steps: nodeIds.slice(1).map((id, index) => ({ instruction: `Continue to ${byId.get(id)?.label ?? id}`, distanceM: usedEdges[index]?.distanceM ?? 0, indoor: true })),
  };
}

const outdoorCache = new Map<string, { expires: number; value: Promise<OutdoorRoute> }>();
interface OutdoorRoute { distanceM: number; durationSeconds: number; coordinates: [number, number][]; steps: { instruction: string; distanceM: number; indoor: false }[]; }

export async function routeOutdoors(from: [number, number], to: [number, number], mode: NavigationMode): Promise<OutdoorRoute> {
  const base = process.env.ROUTING_BASE_URL || "https://valhalla1.openstreetmap.de/route";
  const key = `${from.map((v) => v.toFixed(5))}|${to.map((v) => v.toFixed(5))}|${mode}`;
  const hit = outdoorCache.get(key); if (hit && hit.expires > Date.now()) return hit.value;
  const value = (async () => {
    const payload = { locations: [{ lon: from[0], lat: from[1] }, { lon: to[0], lat: to[1] }], costing: "pedestrian", costing_options: { pedestrian: { type: mode === "wheelchair" ? "wheelchair" : "foot" } }, directions_options: { units: "kilometers" } };
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const separator = base.includes("?") ? "&" : "?";
      const response = await fetch(`${base}${separator}json=${encodeURIComponent(JSON.stringify(payload))}`, { signal: controller.signal, headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(`Routing provider ${response.status}`);
      const data = await response.json(); const leg = data.trip?.legs?.[0];
      if (!leg?.shape) throw new Error("Routing provider returned no path");
      return { distanceM: Math.round(Number(data.trip.summary?.length ?? 0) * 1000), durationSeconds: Math.round(Number(data.trip.summary?.time ?? 0)), coordinates: decodePolyline6(leg.shape), steps: (leg.maneuvers ?? []).map((step: { instruction?: string; length?: number }) => ({ instruction: step.instruction || "Continue", distanceM: Math.round(Number(step.length ?? 0) * 1000), indoor: false as const })) };
    } finally { clearTimeout(timer); }
  })();
  outdoorCache.set(key, { expires: Date.now() + 5 * 60_000, value });
  value.catch(() => { if (outdoorCache.get(key)?.value === value) outdoorCache.delete(key); });
  return value;
}

function decodePolyline6(encoded: string): [number, number][] {
  const result: [number, number][] = []; let index = 0; let lat = 0; let lon = 0;
  while (index < encoded.length) {
    let shift = 0, value = 0, byte: number;
    do { byte = encoded.charCodeAt(index++) - 63; value |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20);
    lat += value & 1 ? ~(value >> 1) : value >> 1; shift = 0; value = 0;
    do { byte = encoded.charCodeAt(index++) - 63; value |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20);
    lon += value & 1 ? ~(value >> 1) : value >> 1; result.push([lon / 1e6, lat / 1e6]);
  }
  return result;
}
