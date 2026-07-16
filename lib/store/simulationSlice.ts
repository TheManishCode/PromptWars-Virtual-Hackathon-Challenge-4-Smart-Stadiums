import type { StateCreator } from "zustand";
import type { Match } from "../types";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { ZONES } from "../logic.js";

interface Zone {
  id: string;
  name: string;
}

export interface SimulationSlice {
  occupancy: Record<string, number>;
  shuttleMins: number;
  cups: number;
  weather: string;
  matches: Match[];
  /** Exact port of the original simTick(): ±4 random walk clamped to
      [2,100] per zone, shuttle countdown resetting to 15, cup counter,
      match minutes with a 5% chance of a goal per live match per tick. */
  tickSimulation: () => void;
}

export const createSimulationSlice: StateCreator<SimulationSlice, [], [], SimulationSlice> = (set) => ({
  occupancy: {
    "gate-a": 42, "gate-b": 35, "gate-c": 71, "gate-d": 28,
    "concourse-n": 55, "concourse-s": 48, "section-100s": 63, "section-130s": 38,
  },
  shuttleMins: 12,
  cups: 1284,
  weather: "CLEAR SKIES 24°C",
  matches: [
    { home: "MEX", away: "BRA", scoreH: 1, scoreA: 1, minute: 63, live: true },
    { home: "USA", away: "JPN", scoreH: 0, scoreA: 2, minute: 41, live: true },
    { home: "FRA", away: "ARG", scoreH: 3, scoreA: 2, minute: 78, live: true },
  ],
  tickSimulation: () =>
    set((state) => {
      const occupancy: Record<string, number> = { ...state.occupancy };
      (ZONES as Zone[]).forEach((z) => {
        const delta = Math.round(Math.random() * 8) - 4;
        occupancy[z.id] = Math.min(100, Math.max(2, occupancy[z.id] + delta));
      });

      let shuttleMins = state.shuttleMins - 1;
      if (shuttleMins <= 0) shuttleMins = 15;

      const cups = state.cups + 3 + Math.floor(Math.random() * 10);

      const matches = state.matches.map((m) => {
        if (!m.live) return m;
        const next = { ...m, minute: m.minute + 1 };
        if (Math.random() < 0.05) {
          if (Math.random() < 0.5) next.scoreH += 1;
          else next.scoreA += 1;
        }
        if (next.minute >= 90) {
          next.minute = 90;
          next.live = false;
        }
        return next;
      });

      return { occupancy, shuttleMins, cups, matches };
    }),
});
