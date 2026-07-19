import { getFootballNews } from "@/lib/newsData";

export async function GET() {
  try {
    const articles = await getFootballNews();
    return Response.json(
      { articles },
      { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=600" } },
    );
  } catch (err) {
    console.error("News fetch failed:", err);
    return Response.json({ articles: [] }, { status: 200 });
  }
}
