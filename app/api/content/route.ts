import { z } from "zod";
import { database, databaseUnavailable } from "@/lib/server/db";

const categorySchema = z.enum(["player", "team", "stadium"]);

export async function GET(request: Request) {
  const parsed = categorySchema.safeParse(new URL(request.url).searchParams.get("category"));
  if (!parsed.success) return Response.json({ error: "Invalid category" }, { status: 400 });
  try {
    const items = await database()< { id: string; title: string; subtitle: string; assetKey: string | null; updatedAt: string }[]>`
      select c.id, c.title, c.subtitle, c.media_asset_key as "assetKey", c.updated_at as "updatedAt"
      from content_items c where c.category = ${parsed.data} and c.active = true
      order by c.sort_order, c.title
    `;
    return Response.json({ items: items.map((item) => ({ ...item, imageUrl: item.assetKey ? `/api/media/${encodeURIComponent(item.assetKey)}?v=${encodeURIComponent(item.updatedAt)}` : null })) },
      { headers: { "cache-control": "public, max-age=60, stale-while-revalidate=300" } });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Content unavailable" }, { status: 500 });
  }
}
