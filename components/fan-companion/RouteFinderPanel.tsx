"use client";

import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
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

  /* "From" tracks the fan's self-reported zone by default — on a real
     deployment this is the QR/NFC checkpoint scan setting current position.
     Adjusted during render (not in an effect) per the React guidance for
     state that follows a prop. */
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
    <Reveal className="panel" delay={1} id="route-panel">
      <span className="agent-tag">Navigation Agent</span>
      <h3>Route finder</h3>
      <p className="sub">
        A* routing over the venue map, weighted live by crowd, accessibility and safety — pick a priority and it finds
        the path, not just an answer.
      </p>
      <form onSubmit={onSubmit}>
        <div className="form-row">
          <label htmlFor="route-from">From</label>
          <select id="route-from" value={fromId} onChange={(e) => setFromId(e.target.value)}>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-row">
          <label htmlFor="route-to">To</label>
          <select id="route-to" value={toId} onChange={(e) => setToId(e.target.value)}>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-row">
          <label htmlFor="route-mode">Priority</label>
          <select id="route-mode" value={mode} onChange={(e) => setMode(e.target.value as RouteMode)}>
            <option value="fastest">Fastest</option>
            <option value="crowd">Least crowded</option>
            <option value="wheelchair">Wheelchair accessible</option>
            <option value="safest">Safest</option>
            <option value="family">Family-friendly</option>
          </select>
        </div>
        <div className="form-actions">
          <button className="wine-btn" type="submit">
            Find route
          </button>
          <span className="status-note" aria-live="polite">
            {status}
          </span>
        </div>
      </form>
      <ol className="incident-feed" aria-live="polite" aria-label="Route steps">
        {steps.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ol>
      <div className="tinted-box" aria-live="polite">
        {explain}
      </div>
    </Reveal>
  );
}
