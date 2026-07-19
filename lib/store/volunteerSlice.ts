import type { StateCreator } from "zustand";
import type { VolunteerProfile, VolunteerTask } from "../types";

export interface VolunteerSlice {
  /* Populated from the real session (lib/client/session.ts), never
     self-declared — see components/volunteer-hub/VolunteerSection.tsx. */
  volunteerProfile: VolunteerProfile | null;
  volunteerTasks: VolunteerTask[]; // newest first
  taskCounter: number;
  setVolunteerProfile: (profile: VolunteerProfile | null) => void;
  submitTask: (task: Omit<VolunteerTask, "id" | "status" | "assignee" | "createdMs">) => void;
  acceptTask: (taskId: string) => void;
  markTaskDone: (taskId: string) => void;
}

export const createVolunteerSlice: StateCreator<VolunteerSlice, [], [], VolunteerSlice> = (set) => ({
  volunteerProfile: null,
  volunteerTasks: [
    { id: "t-1", zoneId: "gate-c", title: "Guide fans through the south plaza surge", description: "Gate C is running hot pre-kickoff — help direct arriving fans toward the shorter Gate B line.", languagesNeeded: ["English", "Spanish"], status: "open", assignee: null, createdMs: Date.now() - 240000 },
    { id: "t-2", zoneId: "section-100s", title: "Escort a wheelchair-accessible group to Section 114", description: "Family of four, one wheelchair user, requested an escort from Gate C.", languagesNeeded: ["English", "Hindi"], status: "open", assignee: null, createdMs: Date.now() - 120000 },
    { id: "t-3", zoneId: "gate-b", title: "Staff the sensory-friendly lane", description: "Two-hour shift supporting fans using the sensory-friendly entrance at Gate B.", languagesNeeded: ["English"], status: "claimed", assignee: { name: "Amara O.", volunteerId: "V-2210", languages: ["English", "French"] }, createdMs: Date.now() - 600000 },
  ],
  taskCounter: 3,

  setVolunteerProfile: (profile) => set({ volunteerProfile: profile }),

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
