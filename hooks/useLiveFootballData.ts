"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { FEED_TTL_MS } from "@/lib/constants";

// Poll each feed at its server-side cache TTL — one shared constant, so the
// two cadences can't drift apart.
const SCORES_POLL_MS = FEED_TTL_MS.scores;
const STANDINGS_POLL_MS = FEED_TTL_MS.standings;
const FIXTURES_POLL_MS = FEED_TTL_MS.fixtures;
const VENUES_POLL_MS = FEED_TTL_MS.venues;
const CONTENT_POLL_MS = FEED_TTL_MS.fixtures; // news + highlights share the 5m cadence

async function fetchJson(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + " -> " + res.status);
  return res.json();
}

/** Pulls live scores, standings and secondary fixtures from our own
    /api/football/* routes (which in turn proxy football-data.org and
    sportmonks.com) and keeps them refreshed on independent intervals
    matched to each route's server-side cache TTL. Mount exactly once,
    in the page shell. */
export function useLiveFootballData() {
  const setLiveScores = useStore((s) => s.setLiveScores);
  const setStandings = useStore((s) => s.setStandings);
  const setSecondaryFixtures = useStore((s) => s.setSecondaryFixtures);
  const setLiveDataStatus = useStore((s) => s.setLiveDataStatus);
  const setWorldCupVenues = useStore((s) => s.setWorldCupVenues);
  const setNewsArticles = useStore((s) => s.setNewsArticles);
  const setHighlightVideos = useStore((s) => s.setHighlightVideos);

  useEffect(() => {
    let cancelled = false;
    setLiveDataStatus("loading");

    const loadScores = () =>
      fetchJson("/api/football/scores")
        .then((data) => !cancelled && setLiveScores(data))
        .catch((err) => console.error("live scores fetch failed", err));

    const loadStandings = () =>
      fetchJson("/api/football/standings")
        .then((data) => !cancelled && setStandings(data))
        .catch((err) => console.error("standings fetch failed", err));

    const loadFixtures = () =>
      fetchJson("/api/football/fixtures")
        .then((data) => !cancelled && setSecondaryFixtures(data))
        .catch((err) => console.error("secondary fixtures fetch failed", err));

    // The venue scraper actually runs an Apify actor synchronously (tens of
    // seconds on a cache miss) — fire it after the fast feeds so it never
    // blocks the initial "ready" status.
    const loadVenues = () =>
      fetchJson("/api/venues")
        .then((data) => !cancelled && setWorldCupVenues(data.venues))
        .catch((err) => console.error("world cup venues fetch failed", err));

    // Dynamic content feeds — fire after the fast feeds to avoid blocking.
    const loadNews = () =>
      fetchJson("/api/news")
        .then((data) => !cancelled && setNewsArticles(data.articles ?? []))
        .catch((err) => console.error("news fetch failed", err));

    const loadHighlights = () =>
      fetchJson("/api/highlights")
        .then((data) => !cancelled && setHighlightVideos(data.videos ?? []))
        .catch((err) => console.error("highlights fetch failed", err));

    Promise.allSettled([loadScores(), loadStandings(), loadFixtures()]).then(() => {
      if (!cancelled) setLiveDataStatus("ready");
    });
    loadVenues();
    loadNews();
    loadHighlights();

    const scoresId = setInterval(loadScores, SCORES_POLL_MS);
    const standingsId = setInterval(loadStandings, STANDINGS_POLL_MS);
    const fixturesId = setInterval(loadFixtures, FIXTURES_POLL_MS);
    const venuesId = setInterval(loadVenues, VENUES_POLL_MS);
    const newsId = setInterval(loadNews, CONTENT_POLL_MS);
    const highlightsId = setInterval(loadHighlights, CONTENT_POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(scoresId);
      clearInterval(standingsId);
      clearInterval(fixturesId);
      clearInterval(venuesId);
      clearInterval(newsId);
      clearInterval(highlightsId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

