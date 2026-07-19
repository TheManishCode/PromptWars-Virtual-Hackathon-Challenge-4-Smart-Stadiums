import { createHash } from "node:crypto";

/* In-memory per-IP rate limiting for the API routes, mirroring each
   feature's original client-side allowCall() threshold, plus a coarser
   global per-IP cap across all AI routes.

   Known limitation (accepted for now): this state is per-process, so it
   does not survive multi-instance or serverless scaling — revisit with a
   Redis-backed limiter before real production traffic. */

const lastCallAt = new Map<string, number>();
const globalWindow = new Map<string, number[]>();

const GLOBAL_MAX_CALLS = 20; // per IP across all AI routes…
const GLOBAL_WINDOW_MS = 60_000; // …per minute

const PRUNE_THRESHOLD = 10_000;
const STALE_AFTER_MS = 10 * 60_000;

/** Multi-instance limiter used by API routes when PostgreSQL is configured.
 * Local/demo environments retain the in-memory implementation below. */
export type RateLimitDecision = "allowed" | "limited" | "unavailable";

export async function allowRequestShared(routeKey: string, ip: string, minMs: number): Promise<RateLimitDecision> {
  if (!process.env.DATABASE_URL) return allowRequest(routeKey, ip, minMs) ? "allowed" : "limited";
  try {
    const { database } = await import("./server/db");
    const sql = database();
    const subject = createHash("sha256")
      .update(process.env.RATE_LIMIT_IP_SALT ?? "local-development-only")
      .update("\0")
      .update(ip)
      .digest("hex");
    return await sql.begin(async (tx) => {
      const route = await tx`
        insert into api_rate_limits (subject_key, window_start, request_count, last_request_at)
        values (${`route:${routeKey}:${subject}`}, now(), 1, now())
        on conflict (subject_key) do update set last_request_at = excluded.last_request_at
          where api_rate_limits.last_request_at <= now() - (${minMs} * interval '1 millisecond')
        returning subject_key
      `;
      if (!route[0]) return "limited" as const;

      const global = await tx`
        insert into api_rate_limits (subject_key, window_start, request_count, last_request_at)
        values (${`global:${subject}`}, now(), 1, now())
        on conflict (subject_key) do update set
          request_count = case
            when api_rate_limits.window_start <= now() - interval '1 minute' then 1
            else api_rate_limits.request_count + 1 end,
          window_start = case
            when api_rate_limits.window_start <= now() - interval '1 minute' then now()
            else api_rate_limits.window_start end,
          last_request_at = now()
          where api_rate_limits.window_start <= now() - interval '1 minute'
             or api_rate_limits.request_count < ${GLOBAL_MAX_CALLS}
        returning subject_key
      `;
      return global[0] ? "allowed" as const : "limited" as const;
    });
  } catch (error) {
    console.error("Shared rate limiter unavailable", error);
    return "unavailable";
  }
}

export async function enforceRateLimit(routeKey: string, request: Request, minMs: number): Promise<Response | null> {
  const decision = await allowRequestShared(routeKey, clientIp(request), minMs);
  if (decision === "allowed") return null;
  if (decision === "limited") return Response.json({ error: "Too many requests" }, { status: 429 });
  return Response.json({ error: "Rate-limit service unavailable" }, { status: 503 });
}

function prune() {
  // Keep the maps from growing unbounded on long-running processes — evict
  // only entries that can no longer affect a rate decision, instead of
  // clear()ing everything (which would momentarily unthrottle every IP).
  const now = Date.now();
  if (lastCallAt.size > PRUNE_THRESHOLD) {
    for (const [key, t] of lastCallAt) {
      if (now - t > STALE_AFTER_MS) lastCallAt.delete(key);
    }
  }
  if (globalWindow.size > PRUNE_THRESHOLD) {
    for (const [ip, times] of globalWindow) {
      if (times.every((t) => now - t >= GLOBAL_WINDOW_MS)) globalWindow.delete(ip);
    }
  }
}

export function allowRequest(routeKey: string, ip: string, minMs: number): boolean {
  prune();
  const now = Date.now();

  const times = globalWindow.get(ip) ?? [];
  const recent = times.filter((t) => now - t < GLOBAL_WINDOW_MS);
  if (recent.length >= GLOBAL_MAX_CALLS) return false;

  const key = routeKey + ":" + ip;
  const last = lastCallAt.get(key);
  if (last !== undefined && now - last < minMs) return false;

  lastCallAt.set(key, now);
  recent.push(now);
  globalWindow.set(ip, recent);
  return true;
}

export function clientIp(request: Request): string {
  // Proxy topology is deployment-specific. Select an explicit provider
  // header, or remove a configured number of trusted right-hand XFF hops.
  const headerName = (process.env.CLIENT_IP_HEADER ?? "x-forwarded-for").toLowerCase();
  const raw = request.headers.get(headerName);
  if (!raw) return "unknown";
  if (headerName !== "x-forwarded-for") return raw.trim().slice(0, 128) || "unknown";

  const hops = raw.split(",").map((value) => value.trim()).filter(Boolean);
  const trustedHops = Math.min(10, Math.max(0, Number(process.env.TRUSTED_PROXY_HOPS ?? 0) || 0));
  const index = hops.length - 1 - trustedHops;
  return index >= 0 ? hops[index].slice(0, 128) : "unknown";
}
