"use client";

import { useCallback } from "react";

/* Port of the original allowCall(key, minMs): one shared timestamp map so
   two components rate-limiting the same key (e.g. chips + send button both
   feeding fan-chat) share one window, exactly like the original single map. */
const lastCallAt: Record<string, number> = {};

export function allowCall(key: string, minMs: number): boolean {
  const now = Date.now();
  if (lastCallAt[key] && now - lastCallAt[key] < minMs) return false;
  lastCallAt[key] = now;
  return true;
}

/** Colocated per-call-site rate limiter. Returns a gate function that is
    true at most once per minMs for this key. */
export function useRateLimitedAction(key: string, minMs: number): () => boolean {
  return useCallback(() => allowCall(key, minMs), [key, minMs]);
}
