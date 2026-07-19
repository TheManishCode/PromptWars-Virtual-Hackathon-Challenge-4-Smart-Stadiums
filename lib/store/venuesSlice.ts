import type { StateCreator } from "zustand";
import type { WorldCupVenue } from "../apifyVenues";

export interface VenuesSlice {
  worldCupVenues: WorldCupVenue[];
  setWorldCupVenues: (venues: WorldCupVenue[]) => void;
}

export const createVenuesSlice: StateCreator<VenuesSlice, [], [], VenuesSlice> = (set) => ({
  worldCupVenues: [],
  setWorldCupVenues: (worldCupVenues) => set({ worldCupVenues }),
});
