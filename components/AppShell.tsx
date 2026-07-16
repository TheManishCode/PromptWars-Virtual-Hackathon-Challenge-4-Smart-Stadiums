"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { collectI18nItems } from "@/lib/i18n";
import { useSimulationTick } from "@/hooks/useSimulationTick";
import { useHeroParallax } from "@/hooks/useHeroParallax";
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
   Section order and the slab wrappers mirror the original document exactly —
   the slab backgrounds and the gap between them are part of the design. */
export function AppShell() {
  useSimulationTick();
  useHeroParallax();

  // High contrast stays classList-driven on <html>, same as the original,
  // so every `html.hc` rule in the ported stylesheet keeps working.
  const highContrast = useStore((s) => s.highContrast);
  useEffect(() => {
    document.documentElement.classList.toggle("hc", highContrast);
  }, [highContrast]);

  // Walk the rendered DOM once so translatePage() has text/attr nodes to
  // swap — without this the language switcher has nothing to translate.
  useEffect(() => {
    collectI18nItems();
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <Ticker />

      <main id="main">
        <div className="slab hero-slab">
          <Nav />
          <HeroSection />
          <Scoreboard />
        </div>

        <div className="slab-gap" aria-hidden="true" />

        <div className="slab">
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
        </div>
      </main>

      <Footer />
    </>
  );
}
