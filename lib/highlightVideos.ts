/* Server-only helper for fetching football highlight videos from YouTube.
   Uses the YouTube Data API v3 (free tier: 10,000 units/day).
   Falls back to empty array if no key is configured or API fails.
   
   This replaces the hardcoded HistoryV2.tsx static video references
   with real, dynamically fetched highlight content. */

import { fetchWithTimeout } from "./server/http";
import { FEED_TTL_MS } from "./constants";

const YOUTUBE_BASE = "https://www.googleapis.com/youtube/v3";

export interface HighlightVideo {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  publishedAt: string;
  channelTitle: string;
  url: string;
}

interface CacheEntry {
  expiresAt: number;
  promise: Promise<unknown>;
}

const cache = new Map<string, CacheEntry>();

async function cached<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.promise as Promise<T>;
  const promise = fetcher().catch((err) => {
    if (cache.get(key)?.promise === promise) cache.delete(key);
    throw err;
  });
  cache.set(key, { expiresAt: Date.now() + ttlMs, promise });
  return promise;
}

/** Fetches World Cup / football highlight videos from YouTube.
 *  Returns empty array if YOUTUBE_API_KEY is not configured or API fails.
 *  Never fabricates video data. */
export async function getHighlightVideos(): Promise<HighlightVideo[]> {
  return cached("highlight-videos", FEED_TTL_MS.fixtures, async () => {
    const key = process.env.YOUTUBE_API_KEY;
    if (!key) return [];

    try {
      const params = new URLSearchParams({
        key,
        part: "snippet",
        q: "FIFA World Cup 2026 highlights",
        type: "video",
        maxResults: "6",
        order: "date",
        videoDuration: "medium",
        safeSearch: "strict",
      });
      const res = await fetchWithTimeout(
        `${YOUTUBE_BASE}/search?${params.toString()}`,
        {},
        8_000,
      );
      if (!res.ok) return [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await res.json();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (data.items ?? []).map((item: any) => ({
        id: item.id?.videoId ?? "",
        title: item.snippet?.title ?? "",
        description: item.snippet?.description ?? "",
        thumbnailUrl: item.snippet?.thumbnails?.high?.url ?? item.snippet?.thumbnails?.default?.url ?? "",
        publishedAt: item.snippet?.publishedAt ?? new Date().toISOString(),
        channelTitle: item.snippet?.channelTitle ?? "",
        url: `https://www.youtube.com/watch?v=${item.id?.videoId ?? ""}`,
      }));
    } catch {
      return [];
    }
  });
}
