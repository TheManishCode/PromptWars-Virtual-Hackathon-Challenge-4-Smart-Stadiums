"use client";

import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
import { FanChatPanel } from "./FanChatPanel";
import { RouteFinderPanel, requestWheelchairRoute } from "./RouteFinderPanel";
import { ZONE_LIST, zoneName } from "@/lib/helpers";
import { ZONE_COLORS } from "@/lib/bowl";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { STADIUM_KB, occupancyStatus, estimateConcessionWaitMinutes } from "@/lib/logic.js";

interface Gate {
  id: string;
  name: string;
  location: string;
  accessible: boolean;
  notes: string;
}

function AccessibilityPanel() {
  return (
    <Reveal className="panel" delay={2}>
      <span className="agent-tag">Accessibility Agent</span>
      <h3>Accessible entry &amp; seating</h3>
      <p className="sub">
        Every gate&apos;s step-free status, at a glance — and one tap into a wheelchair-accessible route.
      </p>
      <ul className="readout" aria-label="Gate accessibility status">
        {(STADIUM_KB.gates as Gate[]).map((gate) => (
          <li key={gate.id}>
            <i
              style={{
                width: 9,
                height: 9,
                display: "inline-block",
                flexShrink: 0,
                background: gate.accessible ? "var(--z-normal)" : "var(--z-low)",
              }}
            />
            <span className="rz">
              {gate.name} — {gate.location}
            </span>
            <span className="rs" style={{ color: gate.accessible ? "var(--z-normal)" : "var(--z-low)" }}>
              {gate.accessible ? "Step-free" : "Stairs only"}
            </span>
          </li>
        ))}
      </ul>
      <div className="tinted-box">{STADIUM_KB.accessibility}</div>
      <div className="form-actions">
        <button className="wine-btn" type="button" onClick={requestWheelchairRoute}>
          Plan a wheelchair-accessible route
        </button>
      </div>
    </Reveal>
  );
}

function VendorPanel() {
  const occupancy = useStore((s) => s.occupancy);
  return (
    <Reveal className="panel" delay={2}>
      <span className="agent-tag">Vendor Intelligence Agent</span>
      <h3>Food &amp; drink wait times</h3>
      <p className="sub">
        Estimated concession line at each zone, from the same live occupancy the Live Pulse bowl shows.
      </p>
      <ul className="readout" aria-label="Estimated concession wait by zone">
        {ZONE_LIST.map((z) => {
          const pct = occupancy[z.id];
          const status = occupancyStatus(pct);
          const waitMin = estimateConcessionWaitMinutes(pct);
          const color = ZONE_COLORS[status.level];
          return (
            <li key={z.id}>
              <i
                style={{
                  width: 9,
                  height: 9,
                  display: "inline-block",
                  flexShrink: 0,
                  transition: "background 1.2s",
                  background: color,
                }}
              />
              <span className="rz">{zoneName(z.id)}</span>
              <span className="rp">{waitMin} min</span>
              <span className="rs" style={{ color }}>
                {status.label}
              </span>
            </li>
          );
        })}
      </ul>
    </Reveal>
  );
}

export function FanSection() {
  return (
    <section className="inner fan-wrap" id="fan" aria-label="Fan companion">
      <Reveal as="h2" className="sec-head">
        Fan
        <br />
        <span className="tone">Companion</span>
      </Reveal>
      <Reveal as="p" delay={1} style={{ color: "var(--gray)", maxWidth: 560, marginTop: 12, fontSize: "14.5px" }}>
        Ask anything about the venue in your own language. It knows where the crowds are right now — and it will route
        you around them.
      </Reveal>

      <FanChatPanel />
      <RouteFinderPanel />
      <AccessibilityPanel />
      <VendorPanel />
    </section>
  );
}
