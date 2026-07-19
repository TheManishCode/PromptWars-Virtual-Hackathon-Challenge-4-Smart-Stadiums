import { getSecondaryFixtures } from "@/lib/footballData";

// No per-IP limiter here: the cached() promise cache in lib/footballData.ts
// already bounds upstream traffic to one call per TTL window no matter how
// hot this route runs, and a min-interval floor 429s React's dev-mode
// double-mount fetches.
export async function GET() {
  try {
    const data = await getSecondaryFixtures();
    return Response.json(data, { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=1800" } });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to reach sportmonks.com" }, { status: 502 });
  }
}
