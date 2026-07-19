import type { StateCreator } from "zustand";
import type { RosterEntry, VolunteerProfile, VolunteerTask } from "../types";

export interface VolunteerSlice {
  /* Frontend-only stand-in for a verified volunteer account — same
     BACKEND TODO as the original: a real deployment needs auth, a
     server-side review queue, and server-owned status. */
  volunteerProfile: VolunteerProfile | null;
  volunteerRoster: RosterEntry[];
  volunteerTasks: VolunteerTask[]; // newest first
  taskCounter: number;
  submitVolunteerProfile: (profile: VolunteerProfile) => void;
  /** Explicit, user-triggered demo control standing in for the organizer's
      invitation flow. Never called automatically — the security handoff
      forbids simulated background verification. */
  simulateOrganizerApproval: () => void;
  submitTask: (task: Omit<VolunteerTask, "id" | "status" | "assignee" | "createdMs">) => void;
  acceptTask: (taskId: string) => void;
  markTaskDone: (taskId: string) => void;
}

/* Keeps the ops-facing volunteer directory in sync with this session's own
   profile. Real version is server-side, populated by every volunteer's
   account, not upserted from one tab. */
function upsertRoster(roster: RosterEntry[], p: VolunteerProfile): RosterEntry[] {
  const existing = roster.find((v) => v.id === p.id);
  if (existing) {
    return roster.map((v) =>
      v.id === p.id ? { ...v, name: p.name, phone: p.phone, languages: p.languages, status: p.status } : v
    );
  }
  return [...roster, { id: p.id, name: p.name, phone: p.phone, languages: p.languages, status: p.status }];
}

export const createVolunteerSlice: StateCreator<VolunteerSlice, [], [], VolunteerSlice> = (set, get) => ({
  volunteerProfile: null,
  volunteerRoster: [
    { id: "V-2210", name: "Amara O.", phone: "+1 555-0142", languages: ["English", "French"], status: "verified" },
    { id: "V-3387", name: "Diego R.", phone: "+1 555-0198", languages: ["English", "Spanish"], status: "pending" },
  ],
  volunteerTasks: [
    { id: "t-1", zoneId: "gate-c", title: "Guide fans through the south plaza surge", description: "Gate C is running hot pre-kickoff — help direct arriving fans toward the shorter Gate B line.", languagesNeeded: ["English", "Spanish"], status: "open", assignee: null, createdMs: Date.now() - 240000 },
    { id: "t-2", zoneId: "section-100s", title: "Escort a wheelchair-accessible group to Section 114", description: "Family of four, one wheelchair user, requested an escort from Gate C.", languagesNeeded: ["English", "Hindi"], status: "open", assignee: null, createdMs: Date.now() - 120000 },
    { id: "t-3", zoneId: "gate-b", title: "Staff the sensory-friendly lane", description: "Two-hour shift supporting fans using the sensory-friendly entrance at Gate B.", languagesNeeded: ["English"], status: "claimed", assignee: { name: "Amara O.", volunteerId: "V-2210", languages: ["English", "French"] }, createdMs: Date.now() - 600000 },
  ],
  taskCounter: 3,

  submitVolunteerProfile: (profile) =>
    set((state) => ({
      volunteerProfile: profile,
      volunteerRoster: upsertRoster(state.volunteerRoster, profile),
    })),

  simulateOrganizerApproval: () => {
    const p = get().volunteerProfile;
    if (!p || p.status !== "pending") return;
    const verified: VolunteerProfile = { ...p, status: "verified" };
    set((state) => ({
      volunteerProfile: verified,
      volunteerRoster: upsertRoster(state.volunteerRoster, verified),
    }));
  },

  submitTask: (task) =>
    set((state) => {
      const taskCounter = state.taskCounter + 1;
      return {
        taskCounter,
        volunteerTasks: [
          { ...task, id: "t-" + taskCounter, status: "open" as const, assignee: null, createdMs: Date.now() },
          ...state.volunteerTasks,
        ],
      };
    }),

  acceptTask: (taskId) =>
    set((state) => {
      const p = state.volunteerProfile;
      if (!p || p.status !== "verified") return {};
      return {
        volunteerTasks: state.volunteerTasks.map((t) =>
          t.id === taskId && t.status === "open"
            ? { ...t, status: "claimed" as const, assignee: { name: p.name, volunteerId: p.id, languages: p.languages } }
            : t
        ),
      };
    }),

  markTaskDone: (taskId) =>
    set((state) => {
      const p = state.volunteerProfile;
      if (!p || p.status !== "verified") return {};
      return {
        volunteerTasks: state.volunteerTasks.map((t) =>
          t.id === taskId && t.status === "claimed" && t.assignee?.volunteerId === p.id
            ? { ...t, status: "done" as const }
            : t
        ),
      };
    }),
});
