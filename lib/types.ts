/* Shared domain types for the StadiumSense store and panels.
   Shapes mirror the original app-script state object one-to-one. */

export type Severity = "low" | "medium" | "high" | "critical" | "unknown";
export type IncidentStatus = "open" | "acknowledged" | "resolved";
export type AdvisorySeverity = "notice" | "elevated" | "critical";
export type TaskStatus = "open" | "claimed" | "done";
export type VolunteerStatus = "pending" | "verified";
export type RouteMode = "fastest" | "crowd" | "wheelchair" | "safest" | "family";

export interface Incident {
  id: string;
  zoneId: string;
  zoneName: string;
  severity: Severity;
  category: string;
  summary: string;
  recommendedAction: string;
  rationale: string;
  timestampMs: number;
  status: IncidentStatus;
}

export interface Advisory {
  id: string;
  zoneId: string; // zone id or "all"
  zoneLabel: string;
  severity: AdvisorySeverity;
  translations: Record<string, string>;
  timestampMs: number;
}

export interface Match {
  home: string;
  away: string;
  scoreH: number;
  scoreA: number;
  minute: number;
  live: boolean;
}

/* Per the security handoff: no government IDs, selfies, or identity-document
   filenames are ever collected. Verification is organizer-issued. */
export interface VolunteerProfile {
  name: string;
  id: string;
  languages: string[];
  phone: string;
  status: VolunteerStatus;
  submittedMs: number;
}

export interface RosterEntry {
  id: string;
  name: string;
  phone: string;
  languages: string[];
  status: VolunteerStatus;
}

export interface TaskAssignee {
  name: string;
  volunteerId: string;
  languages: string[];
}

export interface VolunteerTask {
  id: string;
  zoneId: string;
  title: string;
  description: string;
  languagesNeeded: string[];
  status: TaskStatus;
  assignee: TaskAssignee | null;
  createdMs: number;
}

export interface TicketRegistration {
  id: string;
  name: string;
  phone: string;
  seatDetails: string;
  orderRef: string;
  submittedMs: number;
}
