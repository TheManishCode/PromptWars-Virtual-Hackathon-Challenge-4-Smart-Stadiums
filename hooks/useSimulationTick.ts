"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";

/** Drives the live crowd/match simulation on the original fixed 6-second
    interval. Mount exactly once, in the page shell. */
export function useSimulationTick() {
  useEffect(() => {
    const id = setInterval(() => {
      useStore.getState().tickSimulation();
    }, 6000);
    return () => clearInterval(id);
  }, []);
}
