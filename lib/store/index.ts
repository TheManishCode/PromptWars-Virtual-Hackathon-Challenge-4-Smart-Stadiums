import { create } from "zustand";
import { createSimulationSlice, type SimulationSlice } from "./simulationSlice";
import { createIncidentsSlice, type IncidentsSlice } from "./incidentsSlice";
import { createPreferencesSlice, type PreferencesSlice } from "./preferencesSlice";
import { createVolunteerSlice, type VolunteerSlice } from "./volunteerSlice";
import { createTicketsSlice, type TicketsSlice } from "./ticketsSlice";
import { createLiveFootballSlice, type LiveFootballSlice } from "./liveFootballSlice";
import { createMapSlice, type MapSlice } from "./mapSlice";
import { createVenuesSlice, type VenuesSlice } from "./venuesSlice";
import { createContentSlice, type ContentSlice } from "./contentSlice";

export type StoreState = SimulationSlice &
  IncidentsSlice &
  PreferencesSlice &
  VolunteerSlice &
  TicketsSlice &
  LiveFootballSlice &
  MapSlice &
  VenuesSlice &
  ContentSlice;

/* One store, eight slices. The 6-second occupancy tick fans out to leaf
   consumers (bowl, discs, readout, route costs, vendor waits, transport
   watch, ticker) via per-component selectors, so only what a tick actually
   changes re-renders — the reason this is Zustand and not Context.
   liveFootballSlice holds real data fetched from football-data.org (see
   hooks/useLiveFootballData.ts) — occupancy/incidents/shuttle/cups stay
   simulated since there is no real API for a fictional venue's stadium ops.
   mapSlice holds the fan-companion route finder's last computed route so the
   live stadium map can render the same path. venuesSlice holds real FIFA
   World Cup 2026 host venues.
   ponytail: volunteer/tickets slices are dead client-only state (self-verify,
   in-memory tickets) kept wired only so the not-yet-rewired sections build;
   delete both when those sections are rewired to the volunteer/ticket APIs. */
export const useStore = create<StoreState>()((...a) => ({
  ...createSimulationSlice(...a),
  ...createIncidentsSlice(...a),
  ...createPreferencesSlice(...a),
  ...createVolunteerSlice(...a),
  ...createTicketsSlice(...a),
  ...createLiveFootballSlice(...a),
  ...createMapSlice(...a),
  ...createVenuesSlice(...a),
  ...createContentSlice(...a),
}));
