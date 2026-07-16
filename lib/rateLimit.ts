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

function prune() {
  // keep the maps from growing unbounded on long-running processes
  if (lastCallAt.size > 10_000) lastCallAt.clear();
  if (globalWindow.size > 10_000) globalWindow.clear();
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
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "local";
}
