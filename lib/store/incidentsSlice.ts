import type { StateCreator } from "zustand";
import type { Advisory, Incident, IncidentStatus } from "../types";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { detectCluster } from "../logic.js";

const SEV_RANK: Record<string, number> = { unknown: 0, low: 1, medium: 2, high: 3, critical: 4 };

export interface IncidentsSlice {
  incidents: Incident[]; // newest first
  advisories: Advisory[]; // newest first, max 3
  /** Adds a triaged incident, applying the original cluster escalation:
      a second report from the same zone within 10 minutes bumps severity
      to at least "high" and appends the escalation notes. Returns whether
      the cluster escalation fired (for the status-note copy). */
  addIncident: (incident: Incident) => boolean;
  setIncidentStatus: (id: string, status: IncidentStatus) => void;
  addAdvisory: (advisory: Advisory) => void;
  clearAdvisory: (id: string) => void;
}

export const createIncidentsSlice: StateCreator<IncidentsSlice, [], [], IncidentsSlice> = (set, get) => ({
  incidents: [],
  advisories: [],

  addIncident: (incident) => {
    const existing = get().incidents;
    // Cluster check counts this report together with prior ones in the zone,
    // so the second report in a 10-minute window escalates visibly.
    const clustered: boolean = detectCluster(
      existing.concat([incident]),
      incident.zoneId,
      incident.timestampMs,
      10,
      2
    );
    const stored: Incident = { ...incident };
    if (clustered) {
      if (SEV_RANK[stored.severity] < SEV_RANK.high) stored.severity = "high";
      stored.recommendedAction +=
        " Escalation: multiple reports from this zone within 10 minutes — notify the zone supervisor.";
      stored.rationale +=
        " Escalated by cluster detection: 2 or more incidents in this zone within a 10-minute window.";
    }
    set({ incidents: [stored, ...existing] });
    return clustered;
  },

  setIncidentStatus: (id, status) =>
    set((state) => ({
      incidents: state.incidents.map((i) => (i.id === id ? { ...i, status } : i)),
    })),

  addAdvisory: (advisory) =>
    set((state) => ({ advisories: [advisory, ...state.advisories].slice(0, 3) })),

  clearAdvisory: (id) =>
    set((state) => ({ advisories: state.advisories.filter((a) => a.id !== id) })),
});
