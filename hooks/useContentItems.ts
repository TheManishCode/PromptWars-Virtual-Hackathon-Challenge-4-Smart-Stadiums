"use client";

import { useEffect, useState } from "react";

export interface ContentItem { id: string; title: string; subtitle: string; imageUrl: string | null; updatedAt: string; }

export function useContentItems(category: "player" | "team") {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/content?category=${category}`)
      .then(async (response) => { if (!response.ok) throw new Error(String(response.status)); return response.json(); })
      .then((data) => { if (!cancelled) { setItems(data.items ?? []); setStatus("ready"); } })
      .catch(() => { if (!cancelled) setStatus("unavailable"); });
    return () => { cancelled = true; };
  }, [category]);
  return { items, status };
}
