/* Server-only helpers for live news data. API key is read from process.env
   and never sent to the client — the route in app/api/news/route.ts proxies
   through this so the browser only ever sees normalized JSON.

   Provider priority:
     1. GNews (gnews.io) — generous free tier, 100 requests/day, clean JSON
     2. The Guardian Open Platform — completely free, excellent football coverage
   Both are tried in order; if the primary fails, we fall back. If both fail
   we return an empty array (no fake news articles). */

import { fetchWithTimeout } from "./server/http";
import { FEED_TTL_MS } from "./constants";

const GNEWS_BASE = "https://gnews.io/api/v4";
const GUARDIAN_BASE = "https://content.guardianapis.com";

export interface NewsArticle {
  title: string;
  description: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string;
  source: string;
  category: string;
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

/* ---------- GNews ---------- */

async function fetchGNews(): Promise<NewsArticle[]> {
  const key = process.env.GNEWS_API_KEY;
  if (!key) return [];

  try {
    const params = new URLSearchParams({
      token: key,
      q: "FIFA World Cup 2026 OR football",
      lang: "en",
      max: "6",
      sortby: "publishedAt",
    });
    const res = await fetchWithTimeout(
      `${GNEWS_BASE}/search?${params.toString()}`,
      {},
      8_000,
    );
    if (!res.ok) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await res.json();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (data.articles ?? []).map((a: any) => ({
      title: a.title ?? "",
      description: a.description ?? "",
      url: a.url ?? "#",
      imageUrl: a.image ?? null,
      publishedAt: a.publishedAt ?? new Date().toISOString(),
      source: a.source?.name ?? "GNews",
      category: "football",
    }));
  } catch {
    return [];
  }
}

/* ---------- The Guardian ---------- */

async function fetchGuardianNews(): Promise<NewsArticle[]> {
  const key = process.env.GUARDIAN_API_KEY;
  // The Guardian has a free "test" key that works without registration
  const apiKey = key || "test";

  try {
    const params = new URLSearchParams({
      "api-key": apiKey,
      section: "football",
      q: "World Cup OR FIFA",
      "show-fields": "trailText,thumbnail",
      "page-size": "6",
      "order-by": "newest",
    });
    const res = await fetchWithTimeout(
      `${GUARDIAN_BASE}/search?${params.toString()}`,
      {},
      8_000,
    );
    if (!res.ok) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await res.json();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (data.response?.results ?? []).map((r: any) => ({
      title: r.webTitle ?? "",
      description: r.fields?.trailText ?? "",
      url: r.webUrl ?? "#",
      imageUrl: r.fields?.thumbnail ?? null,
      publishedAt: r.webPublicationDate ?? new Date().toISOString(),
      source: "The Guardian",
      category: r.sectionName ?? "football",
    }));
  } catch {
    return [];
  }
}

/* ---------- public API ---------- */

/** Fetches football/World Cup news from available providers.
 *  GNews is tried first (richer data), then Guardian as fallback.
 *  Returns empty array if all providers fail — never fabricates articles. */
export async function getFootballNews(): Promise<NewsArticle[]> {
  return cached("football-news", FEED_TTL_MS.fixtures, async () => {
    // Try GNews first (if key is configured)
    const gnews = await fetchGNews();
    if (gnews.length > 0) return gnews;

    // Fall back to Guardian (always available with "test" key)
    return fetchGuardianNews();
  });
}
