"use client";

const OPS_KEY_STORAGE = "stadiumsense-ops-key";

/** Staff access key for the ops-center routes, kept in sessionStorage so a
    refresh doesn't lose it but closing the tab does. Only relevant when the
    server sets OPS_ACCESS_KEY; otherwise the routes are open (demo mode). */
export function setOpsKey(key: string) {
  try {
    if (key) sessionStorage.setItem(OPS_KEY_STORAGE, key);
    else sessionStorage.removeItem(OPS_KEY_STORAGE);
  } catch {
    /* storage may be unavailable (private mode) — the key just won't stick */
  }
}

export function getOpsKey(): string {
  try {
    return sessionStorage.getItem(OPS_KEY_STORAGE) ?? "";
  } catch {
    return "";
  }
}

/* Shared POST helper for the 8 AI routes — dedupes the fetch/JSON/throw
   boilerplate every call site repeated in the original. Callers keep
   their own try/catch because each feature has its own offline fallback. */
export async function postAi<T>(path: string, body: unknown): Promise<T> {
  const opsKey = getOpsKey();
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(opsKey ? { "x-ops-key": opsKey } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("API error " + res.status);
  return (await res.json()) as T;
}
