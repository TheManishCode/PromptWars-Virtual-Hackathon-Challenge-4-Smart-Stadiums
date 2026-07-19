"use client";

import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { allowCall } from "@/hooks/useRateLimitedAction";
import { postAi } from "@/hooks/useAiCall";
import { ZONE_LIST, ZONE_IDS } from "@/lib/helpers";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { findRoute, describeRoute, isValidZoneId } from "@/lib/logic.js";

export type RouteMode = "fastest" | "crowd" | "wheelchair" | "safest" | "family";

interface LastRoute {
  fromId: string;
  toId: string;
  mode: RouteMode;
}

/* Route panel needs to be reachable from the Accessibility panel (its
   "plan a wheelchair route" shortcut) — a tiny module-level bridge stands
   in for the original's direct DOM access. */
let externalSetMode: ((m: RouteMode) => void) | null = null;
export function requestWheelchairRoute() {
  externalSetMode?.("wheelchair");
  document.getElementById("route-panel")?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    block: "start",
  });
  document.getElementById("route-from")?.focus();
}

export function RouteFinderPanel() {
  const fanZone = useStore((s) => s.fanZone);
  const occupancy = useStore((s) => s.occupancy);

  const [fromId, setFromId] = useState(fanZone);
  const [toId, setToId] = useState("section-100s");
  const [mode, setMode] = useState<RouteMode>("fastest");
  const [status, setStatus] = useState("");
  const [explain, setExplain] = useState("");
  const [lastRoute, setLastRoute] = useState<LastRoute | null>(null);

  useEffect(() => {
    externalSetMode = setMode;
    return () => {
      externalSetMode = null;
    };
  }, []);

  /* "From" tracks the fan's self-reported zone by default — adjusted during
     render (not in an effect) per the React guidance for state that follows
     a prop. */
  const [prevFanZone, setPrevFanZone] = useState(fanZone);
  if (fanZone !== prevFanZone) {
    setPrevFanZone(fanZone);
    if (isValidZoneId(fanZone, ZONE_IDS)) setFromId(fanZone);
  }

  /* The displayed steps are pure derived state: re-running the same route
     against current occupancy on every crowd tick keeps steps and totals
     live — without re-spending an AI call on the explanation each time. */
  const steps: string[] = useMemo(
    () =>
      lastRoute ? describeRoute(findRoute(lastRoute.fromId, lastRoute.toId, lastRoute.mode, occupancy)) : [],
    [lastRoute, occupancy]
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidZoneId(fromId, ZONE_IDS) || !isValidZoneId(toId, ZONE_IDS)) return;
    if (!allowCall("route-finder", 2500)) return;

    const result = findRoute(fromId, toId, mode, occupancy);
    setLastRoute({ fromId, toId, mode });
    setExplain("");

    if (!result.reachable) {
      setStatus("No route found for that combination.");
      return;
    }
    setStatus("Route ready.");

    try {
      const { explanation } = await postAi<{ explanation: string }>("/api/route-finder", {
        from: fromId,
        to: toId,
        mode,
        occupancy,
      });
      setExplain(explanation);
    } catch {
      setExplain(describeRoute(result).join(" ") + " (Offline routing summary — the AI assistant could not be reached.)");
    }
  }

  return (
    <div className="blade console flex h-full flex-col p-6" id="route-panel">
      <span className="agent-tag self-start">Navigation Agent</span>
      <h3 className="display mt-3 text-2xl">Route finder</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        A* routing over the venue map, weighted live by crowd, accessibility
        and safety. Pick a priority and it finds the path, not just an answer.
      </p>
      <form onSubmit={onSubmit} className="mt-4 grid gap-4">
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="route-from">
            From
          </label>
          <select id="route-from" className="field" value={fromId} onChange={(e) => setFromId(e.target.value)}>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="route-to">
            To
          </label>
          <select id="route-to" className="field" value={toId} onChange={(e) => setToId(e.target.value)}>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="route-mode">
            Priority
          </label>
          <select
            id="route-mode"
            className="field"
            value={mode}
            onChange={(e) => setMode(e.target.value as RouteMode)}
          >
            <option value="fastest">Fastest</option>
            <option value="crowd">Least crowded</option>
            <option value="wheelchair">Wheelchair accessible</option>
            <option value="safest">Safest</option>
            <option value="family">Family-friendly</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-volt" type="submit">
            Find route
          </button>
          <span className="text-[13px] text-muted" aria-live="polite">
            {status}
          </span>
        </div>
      </form>

      {steps.length > 0 && (
        <ol
          aria-live="polite"
          aria-label="Route steps"
          className="mt-4 list-decimal space-y-1.5 border-t border-line-soft pl-5 pt-4 text-[13.5px] leading-relaxed"
        >
          {steps.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      )}
      {explain && (
        <div
          aria-live="polite"
          className="mt-4 rounded border border-volt/25 bg-volt/5 px-3 py-2 text-[13.5px] leading-relaxed"
        >
          {explain}
        </div>
      )}
    </div>
  );
}
