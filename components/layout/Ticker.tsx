"use client";

import { useStore } from "@/lib/store";

function useTickerLine(): { line: string; sr: string } {
  const matches = useStore((s) => s.matches);
  const occupancy = useStore((s) => s.occupancy);
  const shuttleMins = useStore((s) => s.shuttleMins);
  const cups = useStore((s) => s.cups);
  const weather = useStore((s) => s.weather);
  const incidents = useStore((s) => s.incidents);

  const m = matches[0];
  const matchLine =
    m.home + " " + m.scoreH + "-" + m.scoreA + " " + m.away + " " + (m.live ? m.minute + "'" : "FT");
  const openCount = incidents.filter((i) => i.status !== "resolved").length;
  const line =
    "LIVE " + matchLine + "  /  GATE C " + occupancy["gate-c"] + "%  /  NEXT SHUTTLE " +
    shuttleMins + " MIN  /  " + weather + "  /  OPEN INCIDENTS " + openCount +
    "  /  REUSABLE CUPS TODAY " + cups + "  /  ";
  const sr =
    "Score: " + matchLine + ". Gate C occupancy " + occupancy["gate-c"] +
    " percent. Next shuttle in " + shuttleMins + " minutes. " + weather + ". " +
    openCount + " open incidents. " + cups + " reusable cups used today.";
  return { line, sr };
}

/* Broadcast status strip — the page's single marquee. */
export function Ticker() {
  const { line, sr } = useTickerLine();
  return (
    <>
      <div
        className="marquee border-b border-line bg-surface font-mono text-[11.5px] font-semibold uppercase tracking-[0.14em] text-muted"
        aria-hidden="true"
      >
        <div className="marquee-track py-2">
          <span>{line}</span>
          <span>{line}</span>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {sr}
      </p>
    </>
  );
}
