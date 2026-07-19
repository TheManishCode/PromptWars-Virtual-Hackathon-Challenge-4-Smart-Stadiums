import { z } from "zod";
import { database, databaseUnavailable } from "@/lib/server/db";
import { gateNodesFromStored, loadNavigationGraph } from "@/lib/server/navigation";

export async function GET(request: Request) {
  const parsed = z.string().uuid().safeParse(new URL(request.url).searchParams.get("venueId"));
  if (!parsed.success) return Response.json({ error: "Invalid venue" }, { status: 400 });
  try {
    const venues = await database()< { id: string; canonicalName: string; latitude: number | null; longitude: number | null; boundaryGeojson: unknown; gates: unknown; imageAssetKey: string | null; imageUpdatedAt: string | null }[]>`
      select v.id, v.canonical_name as "canonicalName", v.latitude, v.longitude,
        v.boundary_geojson as "boundaryGeojson", v.gates, m.asset_key as "imageAssetKey", m.updated_at as "imageUpdatedAt"
      from venues v left join media_assets m on m.kind = 'stadium' and m.subject_key = v.normalized_name and m.active = true
      where v.id = ${parsed.data} limit 1`;
    if (!venues[0]) return Response.json({ error: "Venue not found" }, { status: 404 });
    const graph = await loadNavigationGraph(parsed.data);
    const storedGates = gateNodesFromStored(parsed.data, venues[0].gates);
    const nodeIds = new Set(graph.nodes.map((node) => node.id));
    const nodes = [...graph.nodes, ...storedGates.filter((node) => !nodeIds.has(node.id))];
    const venue = { ...venues[0], imageUrl: venues[0].imageAssetKey ? `/api/media/${encodeURIComponent(venues[0].imageAssetKey)}?v=${encodeURIComponent(venues[0].imageUpdatedAt ?? "")}` : null };
    return Response.json({ venue, nodes, edges: graph.edges, indoorDataState: graph.nodes.length && graph.edges.length ? "surveyed" : "not-published" }, { headers: { "cache-control": "public, max-age=30, stale-while-revalidate=120" } });
  } catch (error) { return databaseUnavailable(error) ?? Response.json({ error: "Navigation data unavailable" }, { status: 500 }); }
}
