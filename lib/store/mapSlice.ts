import type { StateCreator } from "zustand";
import type { RouteMode } from "../types";

export interface ActiveRoute {
  fromId: string;
  toId: string;
  mode: RouteMode;
}

export interface MapSlice {
  activeRoute: ActiveRoute | null;
  setActiveRoute: (route: ActiveRoute | null) => void;
}

export const createMapSlice: StateCreator<MapSlice, [], [], MapSlice> = (set) => ({
  activeRoute: null,
  setActiveRoute: (activeRoute) => set({ activeRoute }),
});
