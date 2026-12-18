import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createSimulationSlice, type SimulationSlice } from "./simulationSlice";
import { createIncidentsSlice, type IncidentsSlice } from "./incidentsSlice";
import { createPreferencesSlice, type PreferencesSlice } from "./preferencesSlice";
import { createVolunteerSlice, type VolunteerSlice } from "./volunteerSlice";
import { createTicketsSlice, type TicketsSlice } from "./ticketsSlice";
import { createLiveFootballSlice, type LiveFootballSlice } from "./liveFootballSlice";
import { createVenuesSlice, type VenuesSlice } from "./venuesSlice";
import { createContentSlice, type ContentSlice } from "./contentSlice";

export type StoreState = SimulationSlice &
  IncidentsSlice &
  PreferencesSlice &
  VolunteerSlice &
  TicketsSlice &
  LiveFootballSlice &
  VenuesSlice &
  ContentSlice;

/* One store, eight slices. The 6-second occupancy tick fans out to leaf
   consumers (bowl, discs, readout, route costs, vendor waits, transport
   watch, ticker) via per-component selectors, so only what a tick actually
   changes re-renders — the reason this is Zustand and not Context.
   liveFootballSlice holds real data fetched from football-data.org (see
   hooks/useLiveFootballData.ts) — occupancy/incidents/shuttle/cups stay
   simulated since there is no real API for a fictional venue's stadium ops.
   venuesSlice holds real FIFA World Cup 2026 host venues. Navigation is a
   real Dijkstra/Valhalla engine (lib/server/navigation.ts) rendered by
   components/navigation/StadiumMap.tsx — it fetches its own route state
   directly rather than going through this client store.
   volunteerSlice now only holds the session-derived profile (see
   components/volunteer-hub/VolunteerSection.tsx) plus a local demo task
   board; real verification lives server-side (lib/server/auth.ts).
   ponytail: ticketsSlice is still dead client-only state (in-memory
   registrations) kept wired only so TicketsSection builds; delete it when
   that section is rewired to a real ticket API. */
/* Only the fan's own preferences persist across visits — simulation state,
   chat history, and everything else here is intentionally session-only. */
export const useStore = create<StoreState>()(
  persist(
    (...a) => ({
      ...createSimulationSlice(...a),
      ...createIncidentsSlice(...a),
      ...createPreferencesSlice(...a),
      ...createVolunteerSlice(...a),
      ...createTicketsSlice(...a),
      ...createLiveFootballSlice(...a),
      ...createVenuesSlice(...a),
      ...createContentSlice(...a),
    }),
    {
      name: "stadiumsense-preferences",
      partialize: (state) => ({
        language: state.language,
        fanZone: state.fanZone,
        simpleLanguage: state.simpleLanguage,
        tts: state.tts,
        highContrast: state.highContrast,
      }),
    }
  )
);
