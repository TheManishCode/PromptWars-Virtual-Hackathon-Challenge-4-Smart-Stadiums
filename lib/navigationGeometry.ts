export interface MappableNavigationNode {
  id: string;
  label: string;
  kind: "entrance";
  latitude: number;
  longitude: number;
  level: null;
  accessible: true;
  metadata: { source: "stored-venue-gate" };
}

export interface MappableNavigationEdge {
  fromNodeId: string;
  geometryGeojson: GeoJSON.LineString | null;
}

export function gateNodesFromStored(venueId: string, gates: unknown): MappableNavigationNode[] {
  if (!Array.isArray(gates)) return [];
  return gates.flatMap((gate, index) => {
    if (!gate || typeof gate !== "object") return [];
    const item = gate as Record<string, unknown>;
    const latitude = Number(item.latitude);
    const longitude = Number(item.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return [];
    const ref = typeof item.ref === "string" && item.ref.trim() ? item.ref.trim() : `Entrance ${index + 1}`;
    return [{ id: `stored-gate:${venueId}:${index}`, label: ref, kind: "entrance", latitude, longitude, level: null, accessible: true, metadata: { source: "stored-venue-gate" } }];
  });
}

export function exactRouteCoordinates(nodeIds: string[], edges: MappableNavigationEdge[]): [number, number][] | null {
  const segments: [number, number][][] = [];
  for (let index = 0; index < edges.length; index += 1) {
    const edge = edges[index];
    const raw = edge.geometryGeojson?.coordinates;
    if (!Array.isArray(raw) || raw.length < 2 || raw.some((point) => !Array.isArray(point) || point.length < 2 || !Number.isFinite(point[0]) || !Number.isFinite(point[1]))) return null;
    const segment = raw.map((point) => [Number(point[0]), Number(point[1])] as [number, number]);
    if (edge.fromNodeId !== nodeIds[index]) segment.reverse();
    segments.push(segment);
  }
  return segments.flatMap((segment, index) => index === 0 ? segment : segment.slice(1));
}
