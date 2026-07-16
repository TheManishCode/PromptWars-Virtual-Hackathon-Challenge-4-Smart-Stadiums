import { create } from "zustand";
import { createSimulationSlice, type SimulationSlice } from "./simulationSlice";
import { createIncidentsSlice, type IncidentsSlice } from "./incidentsSlice";
import { createPreferencesSlice, type PreferencesSlice } from "./preferencesSlice";
import { createVolunteerSlice, type VolunteerSlice } from "./volunteerSlice";
import { createTicketsSlice, type TicketsSlice } from "./ticketsSlice";

export type StoreState = SimulationSlice &
  IncidentsSlice &
  PreferencesSlice &
  VolunteerSlice &
  TicketsSlice;

/* One store, five slices. The 6-second occupancy tick fans out to leaf
   consumers (bowl, discs, readout, route costs, vendor waits, transport
   watch, ticker) via per-component selectors, so only what a tick actually
   changes re-renders — the reason this is Zustand and not Context. */
export const useStore = create<StoreState>()((...a) => ({
  ...createSimulationSlice(...a),
  ...createIncidentsSlice(...a),
  ...createPreferencesSlice(...a),
  ...createVolunteerSlice(...a),
  ...createTicketsSlice(...a),
}));
