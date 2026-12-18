import "server-only";
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { database, databaseUnavailable } from "@/lib/server/db";

export async function GET(_request: Request, context: { params: Promise<{ assetKey: string }> }) {
  const { assetKey } = await context.params;
  try {
    const rows = await database()< { relativePath: string; mimeType: string }[]>`
      select relative_path as "relativePath", mime_type as "mimeType"
      from media_assets where asset_key = ${assetKey} and active = true limit 1
    `;
    if (!rows[0]) return new Response("Not found", { status: 404 });
    const assetsRoot = await realpath(path.join(process.cwd(), "assets"));
    const resolved = await realpath(path.resolve(assetsRoot, rows[0].relativePath));
    if (resolved !== assetsRoot && !resolved.startsWith(assetsRoot + path.sep)) return new Response("Invalid asset path", { status: 400 });
    const data = await readFile(resolved);
    return new Response(data, {
      headers: {
        "content-type": rows[0].mimeType,
        // /api/content appends ?v=<updatedAt> to every imageUrl it hands out,
        // so a given URL is content-addressed: it can be cached forever, and
        // an edited row simply produces a new URL instead of invalidating this one.
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return databaseUnavailable(error) ?? new Response("Asset unavailable", { status: 404 });
  }
}
