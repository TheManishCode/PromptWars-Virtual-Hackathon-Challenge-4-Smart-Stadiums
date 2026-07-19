"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { collectI18nItems, translatePage, watchForNewContent } from "@/lib/i18n";
import { useSimulationTick } from "@/hooks/useSimulationTick";
import { WorldCanvas } from "@/components/three/WorldCanvas";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import { ScrollProgress } from "@/components/ui/ScrollProgress";
import { Ticker } from "@/components/layout/Ticker";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { HeroSection } from "@/components/hero/HeroSection";
import { Scoreboard } from "@/components/scoreboard/Scoreboard";
import { StadiumsSection } from "@/components/stadiums/StadiumsSection";
import { LivePulseSection } from "@/components/live-pulse/LivePulseSection";
import { PlayersSection } from "@/components/players/PlayersSection";
import { TeamsSection } from "@/components/teams/TeamsSection";
import { GroupsSection } from "@/components/groups/GroupsSection";
import { TicketsSection } from "@/components/tickets/TicketsSection";
import { NewsSection } from "@/components/news/NewsSection";
import { HistorySection } from "@/components/history/HistorySection";
import { FanSection } from "@/components/fan-companion/FanSection";
import { VolunteerSection } from "@/components/volunteer-hub/VolunteerSection";
import { OpsSection } from "@/components/ops-center/OpsSection";

/* The interactive page shell, mounted client-side only (see app/page.tsx).
   The fixed WorldCanvas is the site's spine: one procedural stadium the
   camera travels through as these sections scroll past on top of it. */
export function AppShell() {
  useSimulationTick();

  // High contrast stays classList-driven on <html> so every `html.hc`
  // token swap in globals.css keeps working.
  const highContrast = useStore((s) => s.highContrast);
  useEffect(() => {
    document.documentElement.classList.toggle("hc", highContrast);
  }, [highContrast]);

  // Walk the rendered DOM once so translatePage() has text/attr nodes to
  // swap — without this the language switcher has nothing to translate.
  // watchForNewContent then keeps covering content that mounts later (a
  // fetched card list, a new chat/incident entry, a modal) under whatever
  // language is already active, not just what existed at the last switch.
  useEffect(() => {
    collectI18nItems();
    watchForNewContent(() => {});
    // The chosen language persists across visits (lib/store/index.ts) — a
    // returning non-English visitor needs the page actually re-translated
    // on this fresh load, not just the <select> showing their language.
    const language = useStore.getState().language;
    if (language !== "English") translatePage(language, () => {});
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <WorldCanvas />
      <SmoothScroll />
      <ScrollProgress />
      <div className="grain-layer" aria-hidden="true" />

      <div className="relative z-10">
        <Ticker />
        <Nav />

        <main id="main">
          <HeroSection />
          <Scoreboard />
          <StadiumsSection />
          <LivePulseSection />
          <PlayersSection />
          <TeamsSection />
          <GroupsSection />
          <TicketsSection />
          <NewsSection />
          <HistorySection />
          <FanSection />
          <VolunteerSection />
          <OpsSection />
        </main>

        <Footer />
      </div>
    </>
  );
}
