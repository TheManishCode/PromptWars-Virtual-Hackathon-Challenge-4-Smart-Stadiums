import { getHighlightVideos } from "@/lib/highlightVideos";

export async function GET() {
  try {
    const videos = await getHighlightVideos();
    return Response.json(
      { videos },
      { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=600" } },
    );
  } catch (err) {
    console.error("Highlights fetch failed:", err);
    return Response.json({ videos: [] }, { status: 200 });
  }
}
