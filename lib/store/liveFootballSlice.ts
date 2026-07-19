import type { StateCreator } from "zustand";
import type { LiveMatch, StandingsRow, SecondaryFixture } from "../footballData";

export type LiveDataStatus = "idle" | "loading" | "ready" | "error";

export interface LiveFootballSlice {
  liveMatchesSource: "live" | "upcoming" | "finished" | null;
  liveMatches: LiveMatch[];
  standingsCompetition: string | null;
  standingsSeason: number | null;
  standingsTable: StandingsRow[];
  secondaryLeague: string | null;
  secondaryFixtures: SecondaryFixture[];
  liveDataStatus: LiveDataStatus;
  setLiveScores: (data: { source: "live" | "upcoming" | "finished"; matches: LiveMatch[] }) => void;
  setStandings: (data: { competition: string; season: number; table: StandingsRow[] }) => void;
  setSecondaryFixtures: (data: { league: string; fixtures: SecondaryFixture[] }) => void;
  setLiveDataStatus: (status: LiveDataStatus) => void;
}

export const createLiveFootballSlice: StateCreator<LiveFootballSlice, [], [], LiveFootballSlice> = (set) => ({
  liveMatchesSource: null,
  liveMatches: [],
  standingsCompetition: null,
  standingsSeason: null,
  standingsTable: [],
  secondaryLeague: null,
  secondaryFixtures: [],
  liveDataStatus: "idle",
  setLiveScores: (data) => set({ liveMatchesSource: data.source, liveMatches: data.matches }),
  setStandings: (data) =>
    set({ standingsCompetition: data.competition, standingsSeason: data.season || null, standingsTable: data.table }),
  setSecondaryFixtures: (data) => set({ secondaryLeague: data.league, secondaryFixtures: data.fixtures }),
  setLiveDataStatus: (status) => set({ liveDataStatus: status }),
});
