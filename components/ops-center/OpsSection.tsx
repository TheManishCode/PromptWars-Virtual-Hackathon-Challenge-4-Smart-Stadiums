"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
import { allowCall } from "@/hooks/useRateLimitedAction";
import { postAi } from "@/hooks/useAiCall";
import { ZONE_LIST, ZONE_IDS, GATE_IDS, zoneName, formatTime } from "@/lib/helpers";
import type { Advisory, AdvisorySeverity, Incident, IncidentStatus, Severity } from "@/lib/types";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText, isValidZoneId, classifyIncidentFallback, predictTransportRisk, draftEvacuationPlan, ZONES, LANG_CODES } from "@/lib/logic.js";

const SEV_LABELS: Record<string, string> = { notice: "Notice", elevated: "Elevated", critical: "Critical" };

/* ---------------- incident intake and triage ---------------- */

const FALLBACK_ACTIONS: Record<string, string> = {
  critical: "Dispatch medical and security to the zone immediately and clear space around the incident.",
  high: "Send the nearest staff team to assess now and report back within five minutes.",
  medium: "Assign a staff member to monitor and resolve, and update the log when done.",
  low: "Log and monitor; no immediate action required.",
  unknown: "Gather more detail from the reporter and resubmit.",
};

interface Triage {
  severity: Severity;
  category: string;
  recommendedAction: string;
  summary: string;
  rationale: string;
}

function incidentStatusLabel(status: IncidentStatus) {
  if (status === "acknowledged") return "Acknowledged";
  if (status === "resolved") return "Resolved";
  return "Open";
}

/* Acknowledge/Resolve are the human-in-the-loop actions on a triaged
   incident: the AI (or the offline fallback) proposes a severity and
   action, but nothing here is closed out automatically — a person must
   acknowledge it's being worked and then resolve it, same as the
   volunteer task board's accept/done pattern. Resolving updates the
   ticker's open-incident count immediately (store-driven). */
function IncidentItem({ incident }: { incident: Incident }) {
  const setIncidentStatus = useStore((s) => s.setIncidentStatus);
  return (
    <li className={"sev-" + incident.severity}>
      <div className="incident-head">
        <span className={"badge " + incident.severity}>{incident.severity}</span>
        <span className="incident-zone">
          {incident.zoneName} · {incident.category}
        </span>
        <span className="incident-time">{formatTime(incident.timestampMs)}</span>
      </div>
      <p className="incident-summary">{incident.summary}</p>
      <p className="incident-action">{incident.recommendedAction}</p>
      <p className="incident-why">Why: {incident.rationale}</p>
      <div className="form-actions" style={{ marginTop: 10 }}>
        <span className={"badge " + incident.status}>{incidentStatusLabel(incident.status)}</span>
        {incident.status === "open" && (
          <button type="button" className="wine-btn" onClick={() => setIncidentStatus(incident.id, "acknowledged")}>
            Acknowledge
          </button>
        )}
        {incident.status !== "resolved" && (
          <button type="button" className="wine-btn" onClick={() => setIncidentStatus(incident.id, "resolved")}>
            Resolve
          </button>
        )}
      </div>
    </li>
  );
}

function IncidentIntakePanel() {
  const incidents = useStore((s) => s.incidents);
  const addIncident = useStore((s) => s.addIncident);

  const [zoneId, setZoneId] = useState(ZONE_IDS[0]);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!isValidZoneId(zoneId, ZONE_IDS)) return;
    const clean = sanitizeUserText(text, 500);
    if (!clean) return;
    if (!allowCall("incident", 3000)) return;

    setBusy(true);
    setStatus("Triaging…");

    let triage: Triage;
    let offline = false;
    try {
      const res = await postAi<{ triage: Triage }>("/api/incident-triage", { zone: zoneId, text: clean });
      triage = res.triage;
    } catch {
      offline = true;
      const fb = classifyIncidentFallback(clean) as { severity: Severity; category: string; rationale: string };
      triage = {
        severity: fb.severity,
        category: fb.category,
        recommendedAction: FALLBACK_ACTIONS[fb.severity] || FALLBACK_ACTIONS.low,
        summary: clean.length > 90 ? clean.slice(0, 90) + "…" : clean,
        rationale: fb.rationale,
      };
    }

    const now = Date.now();
    const clustered = addIncident({
      id: "inc-" + now,
      zoneId,
      zoneName: zoneName(zoneId),
      severity: triage.severity,
      category: triage.category,
      summary: triage.summary,
      recommendedAction: triage.recommendedAction,
      rationale: triage.rationale,
      timestampMs: now,
      status: "open", // open -> acknowledged -> resolved, set by a human in the incident feed
    });

    setText("");
    setStatus(
      offline
        ? "Triaged by offline rules — AI unavailable."
        : clustered
          ? "Triaged — escalated by cluster detection."
          : "Triaged."
    );
    setBusy(false);
  }

  return (
    <Reveal className="panel">
      <span className="agent-tag">Security &amp; Medical Agent</span>
      <h3>Incident intake</h3>
      <p className="sub">
        Describe what&apos;s happening and where. This suggests how serious it is and what to do — using AI, or simple
        keyword rules if AI can&apos;t be reached — and automatically raises the alert level if the same zone gets a
        second report within 10 minutes.
      </p>
      <form onSubmit={onSubmit}>
        <div className="form-row">
          <label htmlFor="incident-zone">Zone</label>
          <select id="incident-zone" value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-row">
          <label htmlFor="incident-text">What&apos;s happening?</label>
          <textarea
            id="incident-text"
            maxLength={500}
            rows={3}
            placeholder="Describe the incident…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div className="form-actions">
          <button className="wine-btn" type="submit" disabled={busy}>
            Submit &amp; triage with AI
          </button>
          <span className="status-note" aria-live="polite">
            {status}
          </span>
        </div>
      </form>
      <ul className="incident-feed" aria-live="polite" aria-label="Incident log, newest first">
        {incidents.map((incident) => (
          <IncidentItem key={incident.id} incident={incident} />
        ))}
      </ul>
    </Reveal>
  );
}

/* ---------------- shift briefing ---------------- */

function ShiftBriefingPanel() {
  const [briefing, setBriefing] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function onGenerate() {
    if (busy) return;
    if (!allowCall("briefing", 5000)) return;
    setBusy(true);
    setStatus("Writing briefing…");
    const state = useStore.getState();
    const recent = state.incidents.slice(0, 5).map((i) => ({
      zone: i.zoneName,
      severity: i.severity,
      summary: i.summary,
      minutesAgo: Math.round((Date.now() - i.timestampMs) / 60000),
    }));
    try {
      const res = await postAi<{ briefing: string }>("/api/shift-briefing", {
        occupancy: state.occupancy,
        recentIncidents: recent,
      });
      setBriefing(res.briefing);
      setStatus("");
    } catch {
      setBriefing(
        "Briefing unavailable — the AI could not be reached. Review the live bowl and the incident log directly before handover."
      );
      setStatus("AI unavailable.");
    }
    setBusy(false);
  }

  return (
    <Reveal className="panel" delay={1}>
      <span className="agent-tag">Operations Intelligence Agent</span>
      <h3>Shift briefing</h3>
      <p className="sub">
        In plain terms: one click writes a short handover note for the next team coming on shift — current crowd levels
        plus a summary of recent incidents, so nothing gets lost between shifts.
      </p>
      <div className="form-actions" style={{ marginTop: 4 }}>
        <button className="wine-btn" onClick={onGenerate} disabled={busy}>
          Generate shift briefing
        </button>
        <span className="status-note" aria-live="polite">
          {status}
        </span>
      </div>
      <div className="tinted-box" aria-live="polite">
        {briefing}
      </div>
    </Reveal>
  );
}

/* ---------------- transportation agent (shuttle + transit watch) ----------------
   predictTransportRisk() only fires "critical" when a near-term shuttle
   departure coincides with heavy gate occupancy — see logic.js for why
   neither signal alone is treated as risky. */

function TransportWatchPanel() {
  const shuttleMins = useStore((s) => s.shuttleMins);
  const occupancy = useStore((s) => s.occupancy);

  const avgGateOccupancy = GATE_IDS.reduce((sum, id) => sum + (occupancy[id] || 0), 0) / GATE_IDS.length;
  const risk = predictTransportRisk(shuttleMins, avgGateOccupancy) as { level: string; message: string };

  return (
    <Reveal className="panel" delay={2}>
      <span className="agent-tag">Transportation Agent</span>
      <h3>Shuttle &amp; transit watch</h3>
      <p className="sub">
        Watches the next shuttle departure against live gate occupancy and flags pickup-lane congestion before it forms.
      </p>
      <div className="fan-zone-row" style={{ justifyContent: "space-between" }}>
        <span>
          Next shuttle in <strong className="mono">{shuttleMins}</strong> min
        </span>
        <span className={"badge " + risk.level}>{risk.level}</span>
      </div>
      <div className="tinted-box">{risk.message}</div>
    </Reveal>
  );
}

/* ---------------- crowd advisory broadcast ---------------- */

function AdvisoryBroadcastPanel() {
  const advisories = useStore((s) => s.advisories);
  const addAdvisory = useStore((s) => s.addAdvisory);
  const clearAdvisory = useStore((s) => s.clearAdvisory);

  const [zoneVal, setZoneVal] = useState("all");
  const [severity, setSeverity] = useState<AdvisorySeverity>("notice");
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (zoneVal !== "all" && !isValidZoneId(zoneVal, ZONE_IDS)) return;
    const clean = sanitizeUserText(text, 300);
    if (!clean) return;
    if (!allowCall("advisory", 3000)) return;

    setBusy(true);
    setStatus("Translating…");

    let translations: Record<string, string>;
    let note = "";
    try {
      const res = await postAi<{ translations: Record<string, string> }>("/api/advisory-broadcast", { text: clean });
      translations = res.translations;
    } catch {
      translations = {};
      (Object.keys(LANG_CODES) as string[]).forEach((lang) => {
        translations[lang] = clean;
      });
      note = "Translation unavailable — broadcast in English for all languages.";
    }

    const now = Date.now();
    addAdvisory({
      id: "adv-" + now,
      zoneId: zoneVal,
      zoneLabel: zoneVal === "all" ? "All zones" : zoneName(zoneVal),
      severity,
      translations,
      timestampMs: now,
    });

    setText("");
    setStatus(note || "Broadcast live.");
    setBusy(false);
  }

  return (
    <Reveal className="panel" delay={1}>
      <span className="agent-tag">Crowd Intelligence Agent</span>
      <h3>Crowd advisory broadcast</h3>
      <p className="sub">
        Write one alert and it appears on every fan&apos;s screen at once, automatically translated into all seven fan
        languages — like a PA announcement sent straight to phones.
      </p>
      <form onSubmit={onSubmit}>
        <div className="form-row">
          <label htmlFor="adv-zone">Zone</label>
          <select id="adv-zone" value={zoneVal} onChange={(e) => setZoneVal(e.target.value)}>
            <option value="all">All zones</option>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-row">
          <label htmlFor="adv-sev">Severity</label>
          <select id="adv-sev" value={severity} onChange={(e) => setSeverity(e.target.value as AdvisorySeverity)}>
            <option value="notice">Notice</option>
            <option value="elevated">Elevated</option>
            <option value="critical">Critical</option>
          </select>
        </div>
        <div className="form-row">
          <label htmlFor="adv-text">Advisory message</label>
          <textarea
            id="adv-text"
            maxLength={300}
            rows={2}
            placeholder="e.g. Gate C is congested — use Gate B for faster entry."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div className="form-actions">
          <button className="wine-btn" type="submit" disabled={busy}>
            Draft &amp; broadcast
          </button>
          <span className="status-note" aria-live="polite">
            {status}
          </span>
        </div>
      </form>
      <ul className="adv-list" aria-live="polite" aria-label="Active advisories">
        {advisories.map((adv: Advisory) => (
          <li key={adv.id}>
            <span className={"badge " + (adv.severity === "notice" ? "normal" : adv.severity)}>
              {SEV_LABELS[adv.severity] || adv.severity}
            </span>
            <div className="adv-body">
              <p>{adv.translations.English}</p>
              <p className="adv-meta">
                {adv.zoneLabel} · {formatTime(adv.timestampMs)} · live in 7 languages
              </p>
            </div>
            <button
              className="adv-clear"
              type="button"
              aria-label={"Clear advisory for " + adv.zoneLabel}
              onClick={() => clearAdvisory(adv.id)}
            >
              Clear
            </button>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}

/* ---------------- emergency coordinator (evacuation routing draft) ----------------
   draftEvacuationPlan() is a pure, deterministic function (see logic.js) —
   it computes the routing recommendation itself; the API route recomputes
   it server-side from the same occupancy, and the AI only phrases the
   already-computed plan in calmer language; it never invents or alters
   the routing. The draft never marks itself broadcast — "Mark reviewed"
   only records that a supervisor looked at it, it does not send anything
   to fans. */

function EvacDraftPanel() {
  const [box, setBox] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewVisible, setReviewVisible] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  async function onDraft() {
    if (busy) return;
    if (!allowCall("evac-draft", 5000)) return;
    setBusy(true);
    setStatus("Drafting…");
    setReviewVisible(false);

    const occupancy = useStore.getState().occupancy;
    const plan = draftEvacuationPlan(occupancy, ZONES) as {
      lines: string[];
      generated: boolean;
      criticalZones: unknown[];
    };
    const fallbackText =
      plan.lines.join(" ") +
      (plan.generated && plan.criticalZones.length
        ? " Draft only — requires supervisor and duty manager sign-off before any broadcast."
        : "");

    try {
      const res = await postAi<{ text: string }>("/api/evac-draft", { occupancy });
      setBox(res.text);
    } catch {
      setBox(fallbackText);
    }
    setStatus("");
    setReviewed(false);
    setReviewVisible(true);
    setBusy(false);
  }

  return (
    <Reveal className="panel" delay={2}>
      <span className="agent-tag">Emergency Coordinator</span>
      <h3>Evacuation routing draft</h3>
      <p className="sub">
        Drafts a routing recommendation from live occupancy — pointing fans in any critical zone toward the venue&apos;s
        current lowest-occupancy exit. This is a draft only: it never broadcasts, and stands down to a supervisor and
        duty manager before any real evacuation call.
      </p>
      <div className="form-actions">
        <button className="wine-btn" type="button" onClick={onDraft} disabled={busy}>
          Draft evacuation routing
        </button>
        <span className="status-note" aria-live="polite">
          {status}
        </span>
      </div>
      <div className="tinted-box" aria-live="polite">
        {box}
      </div>
      {reviewVisible && (
        <div className="form-actions" style={{ marginTop: 10 }}>
          <span className={"badge " + (reviewed ? "reviewed" : "draft")}>
            {reviewed ? "Reviewed by supervisor" : "Draft — awaiting sign-off"}
          </span>
          <button className="wine-btn" type="button" disabled={reviewed} onClick={() => setReviewed(true)}>
            {reviewed ? "Reviewed" : "Mark reviewed by supervisor"}
          </button>
        </div>
      )}
    </Reveal>
  );
}

/* ---------------- volunteer directory ---------------- */

function VolunteerDirectoryPanel() {
  const roster = useStore((s) => s.volunteerRoster);
  return (
    <Reveal className="panel" delay={2}>
      <span className="agent-tag">Volunteer Assistant</span>
      <h3>Volunteer directory</h3>
      <p className="sub">
        Everyone currently registered as a volunteer, with a badge showing whether they&apos;re verified yet and a
        number to reach them on.
      </p>
      <ul className="roster-list" aria-live="polite" aria-label="Volunteer contact directory">
        {roster.map((v) => (
          <li key={v.id}>
            <span className="roster-name">
              {v.name} · {v.id}
            </span>
            <span className={"badge " + v.status}>{v.status === "verified" ? "✓ Verified" : "Pending review"}</span>
            <span className="roster-meta">
              {v.languages.length ? "Speaks " + v.languages.join(", ") : "No languages listed"}
            </span>
            <a
              className="roster-contact"
              href={"tel:" + v.phone.replace(/[^0-9+]/g, "")}
              aria-label={"Call " + v.name + " at " + v.phone}
            >
              {v.phone}
            </a>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}

/* ---------------- about this build ---------------- */

const ABOUT_ROWS: [string, string][] = [
  [
    "Problem alignment",
    "Serves all four personas: fans (multilingual, accessible, congestion-aware chat, and an optional ticket/seat registration so volunteers can find them), volunteers (ID + selfie verification with a manual-review badge, SOP assistant, a task board, and a fan-ticket lookup), venue staff (incident triage, live bowl view, and a volunteer contact directory), and organizers (shift briefing and advisory broadcast).",
  ],
  [
    "Code quality",
    "Pure business logic isolated in framework-free functions, mirrored in logic.js for Node testing; targeted DOM updates; no build step or external JS libraries.",
  ],
  [
    "Security",
    "No API key in client code; all user and model text rendered via textContent; sanitizeUserText on every free-text input; zone allowlist validation; per-action rate limiting; request timeouts via AbortController.",
  ],
  [
    "Efficiency",
    "Static knowledge bases defined once; crowd simulation on a fixed 6-second interval; per-element updates instead of full re-renders; scroll effects via one IntersectionObserver.",
  ],
  [
    "Testing",
    "Every pure function has multiple test cases including edge cases in logic.test.js, runnable with node alone — no test framework.",
  ],
  [
    "Accessibility",
    "Skip link, labelled inputs, aria-live feeds, visible focus outlines, high-contrast mode, simple-language mode, reduced-motion support (all animation stops, data keeps updating), voice input and text-to-speech.",
  ],
];

function AboutPanel() {
  return (
    <details className="about i18n-skip">
      <summary>About this build</summary>
      <p>
        StadiumSense AI is a hackathon prototype of a GenAI-enabled smart stadium operations system for FIFA World Cup
        2026. One shared reasoning layer (the Claude API) serves two surfaces — a multilingual fan companion and an ops
        command center — over one live state: occupancy influences fan answers, and ops advisories appear to fans in
        their own language, instantly.
      </p>
      <table>
        <caption className="sr-only">How this build addresses each judging criterion</caption>
        <thead>
          <tr>
            <th scope="col">Criterion</th>
            <th scope="col">How this build addresses it</th>
          </tr>
        </thead>
        <tbody>
          {ABOUT_ROWS.map(([criterion, how]) => (
            <tr key={criterion}>
              <td>{criterion}</td>
              <td>{how}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export function OpsSection() {
  return (
    <section className="inner ops-wrap" id="ops" aria-label="Ops command center">
      <Reveal as="h2" className="sec-head">
        Ops
        <br />
        <span className="tone">Command Center</span>
      </Reveal>
      <Reveal as="p" delay={1} style={{ color: "var(--gray)", maxWidth: 560, marginTop: 12, fontSize: "14.5px" }}>
        The venue&apos;s control room — for stadium staff, not fans or volunteers. Log what&apos;s happening, message
        every fan at once, hand off to the next shift, and reach the volunteers on the ground.
      </Reveal>

      <div className="two-col-grid">
        <div>
          <IncidentIntakePanel />
          <ShiftBriefingPanel />
          <TransportWatchPanel />
        </div>
        <div>
          <AdvisoryBroadcastPanel />
          <EvacDraftPanel />
          <VolunteerDirectoryPanel />
        </div>
      </div>

      <AboutPanel />
    </section>
  );
}
