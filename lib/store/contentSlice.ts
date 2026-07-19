import type { StateCreator } from "zustand";

export interface NewsArticle {
  title: string;
  description: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string;
  source: string;
  category: string;
}

export interface HighlightVideo {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  publishedAt: string;
  channelTitle: string;
  url: string;
}

export interface ContentSlice {
  newsArticles: NewsArticle[];
  highlightVideos: HighlightVideo[];
  newsStatus: "idle" | "loading" | "ready" | "error";
  highlightsStatus: "idle" | "loading" | "ready" | "error";
  setNewsArticles: (articles: NewsArticle[]) => void;
  setHighlightVideos: (videos: HighlightVideo[]) => void;
  setNewsStatus: (status: ContentSlice["newsStatus"]) => void;
  setHighlightsStatus: (status: ContentSlice["highlightsStatus"]) => void;
}

export const createContentSlice: StateCreator<ContentSlice, [], [], ContentSlice> = (set) => ({
  newsArticles: [],
  highlightVideos: [],
  newsStatus: "idle",
  highlightsStatus: "idle",
  setNewsArticles: (newsArticles) => set({ newsArticles, newsStatus: "ready" }),
  setHighlightVideos: (highlightVideos) => set({ highlightVideos, highlightsStatus: "ready" }),
  setNewsStatus: (newsStatus) => set({ newsStatus }),
  setHighlightsStatus: (highlightsStatus) => set({ highlightsStatus }),
});
