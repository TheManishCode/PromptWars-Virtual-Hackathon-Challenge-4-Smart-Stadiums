import type { StateCreator } from "zustand";
import type { TicketRegistration } from "../types";

export interface TicketsSlice {
  /* Fan-submitted seat/contact info so a verified volunteer can identify and
     help a specific fan — never a payment record, just identification. */
  ticketRegistrations: TicketRegistration[]; // newest first
  ticketRegCounter: number;
  registerTicket: (reg: Omit<TicketRegistration, "id" | "submittedMs">) => void;
}

export const createTicketsSlice: StateCreator<TicketsSlice, [], [], TicketsSlice> = (set) => ({
  ticketRegistrations: [
    { id: "r-1", name: "Noah P.", phone: "+1 555-0110", seatDetails: "Section 114, Row 6, Seat 12", orderRef: "MRD-88213", submittedMs: Date.now() - 500000 },
  ],
  ticketRegCounter: 1,

  registerTicket: (reg) =>
    set((state) => {
      const ticketRegCounter = state.ticketRegCounter + 1;
      return {
        ticketRegCounter,
        ticketRegistrations: [
          { ...reg, id: "r-" + ticketRegCounter, submittedMs: Date.now() },
          ...state.ticketRegistrations,
        ],
      };
    }),
});
