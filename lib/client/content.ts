"use client";

export interface ContentItem {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
}

/** Reused by Teams/Players/Stadiums — all three render the same DB-editable
    media pipeline (media_assets + content_items -> /api/content). Throws on
    a real request failure so callers can tell "API is down" apart from "zero
    rows configured" — those need different messages, not the same blank grid. */
export async function fetchContentItems(category: "player" | "team" | "stadium"): Promise<ContentItem[]> {
  const res = await fetch(`/api/content?category=${category}`);
  if (!res.ok) throw new Error(`/api/content?category=${category} failed (${res.status})`);
  const data = await res.json();
  return (data.items ?? []) as ContentItem[];
}
