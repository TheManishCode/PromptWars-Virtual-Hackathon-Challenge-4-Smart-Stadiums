"use client";

/* Shared POST helper for the AI routes — dedupes the fetch/JSON/throw
   boilerplate every call site repeated in the original. Callers keep
   their own try/catch because each feature has its own offline fallback.
   Staff-only routes authorize off the httpOnly session cookie (see
   lib/client/session.ts) which the browser attaches automatically — this
   helper never carries a manually-set credential in JS-readable storage. */
export async function postAi<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("API error " + res.status);
  return (await res.json()) as T;
}
