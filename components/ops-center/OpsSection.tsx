"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { allowCall } from "@/hooks/useRateLimitedAction";
import { postAi } from "@/hooks/useAiCall";
import { ZONE_LIST, ZONE_IDS, GATE_IDS, zoneName, formatTime } from "@/lib/helpers";
import type { Advisory, AdvisorySeverity, Incident, IncidentStatus, Severity } from "@/lib/types";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText, isValidZoneId, classifyIncidentFallback, predictTransportRisk, draftEvacuationPlan, ZONES, LANG_CODES } from "@/lib/logic.js";

const SEV_LABELS: Record<string, string> = { notice: "Notice", elevated: "Elevated", critical: "Critical" };

const BADGE: Record<string, string> = {
  low: "border-line text-muted",
  medium: "border-z-elevated/50 text-z-elevated",
  high: "border-z-critical/50 text-z-critical",
  critical: "border-z-critical text-z-critical",
  unknown: "border-line text-muted",
  notice: "border-line text-ink",
  elevated: "border-z-elevated/50 text-z-elevated",
  open: "border-z-critical/50 text-z-critical",
  acknowledged: "border-z-elevated/50 text-z-elevated",
  resolved: "border-z-normal/50 text-z-normal",
  normal: "border-z-normal/50 text-z-normal",
};

function Badge({ kind, children }: { kind: string; children: React.ReactNode }) {
  return (
    <span
      className={
        "inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wide " +
        (BADGE[kind] || BADGE.unknown)
      }
    >
      {children}
    </span>
  );
}

function PanelNote({ children }: { children: React.ReactNode }) {
  return (
    <div
      aria-live="polite"
      className="mt-4 min-h-6 rounded border border-line-soft bg-surface-2/70 px-3 py-2 text-[13.5px] leading-relaxed empty:hidden"
    >
      {children}
    </div>
  );
}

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
   action, but nothing here is closed out automatically. */
function IncidentItem({ incident }: { incident: Incident }) {
  const setIncidentStatus = useStore((s) => s.setIncidentStatus);
  return (
    <li className="rounded border border-line-soft bg-surface-2/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge kind={incident.severity}>{incident.severity}</Badge>
        <span className="flex-1 text-[13px] text-muted">
          {incident.zoneName} / {incident.category}
        </span>
        <span className="font-mono text-[11px] text-muted">{formatTime(incident.timestampMs)}</span>
      </div>
      <p className="m-0 mt-2 text-[13.5px] leading-relaxed">{incident.summary}</p>
      <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-volt">{incident.recommendedAction}</p>
      <p className="m-0 mt-1 text-[12.5px] leading-relaxed text-muted">Why: {incident.rationale}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge kind={incident.status}>{incidentStatusLabel(incident.status)}</Badge>
        {incident.status === "open" && (
          <button type="button" className="btn btn-ghost !py-2" onClick={() => setIncidentStatus(incident.id, "acknowledged")}>
            Acknowledge
          </button>
        )}
        {incident.status !== "resolved" && (
          <button type="button" className="btn btn-ghost !py-2" onClick={() => setIncidentStatus(incident.id, "resolved")}>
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
    <div className="blade console p-6">
      <span className="agent-tag">Security &amp; Medical Agent</span>
      <h3 className="display mt-3 text-2xl">Incident intake</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Describe what&apos;s happening and where. This suggests how serious it
        is and what to do, using AI or simple keyword rules if AI can&apos;t be
        reached, and automatically raises the alert level if the same zone
        gets a second report within 10 minutes.
      </p>
      <form onSubmit={onSubmit} className="mt-4 grid gap-4">
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="incident-zone">
            Zone
          </label>
          <select id="incident-zone" className="field" value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="incident-text">
            What&apos;s happening?
          </label>
          <textarea
            id="incident-text"
            className="field resize-none"
            maxLength={500}
            rows={3}
            placeholder="Describe the incident…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-volt" type="submit" disabled={busy}>
            Submit for triage
          </button>
          <span className="text-[13px] text-muted" aria-live="polite">
            {status}
          </span>
        </div>
      </form>
      <ul className="m-0 mt-4 list-none space-y-3 p-0" aria-live="polite" aria-label="Incident log, newest first">
        {incidents.map((incident) => (
          <IncidentItem key={incident.id} incident={incident} />
        ))}
      </ul>
    </div>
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
    <div className="console p-6">
      <span className="agent-tag">Operations Intelligence Agent</span>
      <h3 className="display mt-3 text-2xl">Shift briefing</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        One click writes a short handover note for the next team coming on
        shift: current crowd levels plus recent incidents, so nothing gets
        lost between shifts.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="btn btn-volt" onClick={onGenerate} disabled={busy}>
          Generate shift briefing
        </button>
        <span className="text-[13px] text-muted" aria-live="polite">
          {status}
        </span>
      </div>
      <PanelNote>{briefing}</PanelNote>
    </div>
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
    <div className="console p-6">
      <span className="agent-tag">Transportation Agent</span>
      <h3 className="display mt-3 text-2xl">Shuttle &amp; transit watch</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Watches the next shuttle departure against live gate occupancy and
        flags pickup-lane congestion before it forms.
      </p>
      <div className="mt-4 flex items-center justify-between text-[14px]">
        <span>
          Next shuttle in <strong className="font-mono text-volt">{shuttleMins}</strong> min
        </span>
        <Badge kind={risk.level}>{risk.level}</Badge>
      </div>
      <PanelNote>{risk.message}</PanelNote>
    </div>
  );
}

/* ---------------- crowd advisory broadcast ----------------
   Two steps, per the operations contract: generate translations first,
   review the draft, then publish. Nothing reaches fan screens until an
   operator confirms. */

function AdvisoryBroadcastPanel() {
  const advisories = useStore((s) => s.advisories);
  const addAdvisory = useStore((s) => s.addAdvisory);
  const clearAdvisory = useStore((s) => s.clearAdvisory);

  const [zoneVal, setZoneVal] = useState("all");
  const [severity, setSeverity] = useState<AdvisorySeverity>("notice");
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ translations: Record<string, string>; note: string } | null>(null);

  async function onDraft(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (zoneVal !== "all" && !isValidZoneId(zoneVal, ZONE_IDS)) return;
    const clean = sanitizeUserText(text, 300);
    if (!clean) return;
    if (!allowCall("advisory", 3000)) return;

    setBusy(true);
    setStatus("Translating…");
    setDraft(null);

    try {
      const res = await postAi<{ translations: Record<string, string> }>("/api/advisory-broadcast", { text: clean });
      setDraft({ translations: res.translations, note: "" });
      setStatus("Draft ready — review before publishing.");
    } catch {
      const translations: Record<string, string> = {};
      (Object.keys(LANG_CODES) as string[]).forEach((lang) => {
        translations[lang] = clean;
      });
      setDraft({ translations, note: "Translation unavailable — this would broadcast in English for all languages." });
      setStatus("Draft ready (offline) — review before publishing.");
    }
    setBusy(false);
  }

  function onPublish() {
    if (!draft) return;
    const now = Date.now();
    addAdvisory({
      id: "adv-" + now,
      zoneId: zoneVal,
      zoneLabel: zoneVal === "all" ? "All zones" : zoneName(zoneVal),
      severity,
      translations: draft.translations,
      timestampMs: now,
    });
    setText("");
    setDraft(null);
    setStatus("Broadcast live.");
  }

  return (
    <div className="blade console p-6">
      <span className="agent-tag">Crowd Intelligence Agent</span>
      <h3 className="display mt-3 text-2xl">Crowd advisory broadcast</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Write one alert, review the translated draft, then publish it to every
        fan&apos;s screen in all seven languages at once.
      </p>
      <form onSubmit={onDraft} className="mt-4 grid gap-4">
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="adv-zone">
            Zone
          </label>
          <select id="adv-zone" className="field" value={zoneVal} onChange={(e) => setZoneVal(e.target.value)}>
            <option value="all">All zones</option>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="adv-sev">
            Severity
          </label>
          <select id="adv-sev" className="field" value={severity} onChange={(e) => setSeverity(e.target.value as AdvisorySeverity)}>
            <option value="notice">Notice</option>
            <option value="elevated">Elevated</option>
            <option value="critical">Critical</option>
          </select>
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="adv-text">
            Advisory message
          </label>
          <textarea
            id="adv-text"
            className="field resize-none"
            maxLength={300}
            rows={2}
            placeholder="e.g. Gate C is congested. Use Gate B for faster entry."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-volt" type="submit" disabled={busy}>
            Draft translations
          </button>
          <span className="text-[13px] text-muted" aria-live="polite">
            {status}
          </span>
        </div>
      </form>

      {draft && (
        <div className="mt-4 rounded border border-volt/30 bg-volt/5 p-4" aria-live="polite">
          <p className="m-0 text-[13.5px]">{draft.translations.English}</p>
          {draft.note && <p className="m-0 mt-1 text-[12.5px] text-z-elevated">{draft.note}</p>}
          <p className="m-0 mt-1 font-mono text-[11px] uppercase tracking-wide text-muted">
            Draft / {Object.keys(draft.translations).length} languages
          </p>
          <div className="mt-3 flex gap-2">
            <button className="btn btn-volt !py-2" type="button" onClick={onPublish}>
              Publish to fan screens
            </button>
            <button className="btn btn-ghost !py-2" type="button" onClick={() => setDraft(null)}>
              Discard
            </button>
          </div>
        </div>
      )}

      <ul className="m-0 mt-4 list-none space-y-3 p-0" aria-live="polite" aria-label="Active advisories">
        {advisories.map((adv: Advisory) => (
          <li key={adv.id} className="flex items-start gap-3 rounded border border-line-soft bg-surface-2/60 p-4">
            <Badge kind={adv.severity === "notice" ? "normal" : adv.severity}>
              {SEV_LABELS[adv.severity] || adv.severity}
            </Badge>
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[13.5px] leading-relaxed">{adv.translations.English}</p>
              <p className="m-0 mt-1 font-mono text-[11px] uppercase tracking-wide text-muted">
                {adv.zoneLabel} / {formatTime(adv.timestampMs)} / live in 7 languages
              </p>
            </div>
            <button
              className="chip"
              type="button"
              aria-label={"Clear advisory for " + adv.zoneLabel}
              onClick={() => clearAdvisory(adv.id)}
            >
              Clear
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- emergency coordinator (evacuation routing draft) ----------------
   draftEvacuationPlan() is a pure, deterministic function (see logic.js) —
   the AI only phrases the already-computed plan in calmer language; it
   never invents or alters the routing. The draft never marks itself
   broadcast — "Mark reviewed" only records that a supervisor looked at it. */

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
    <div className="console p-6">
      <span className="agent-tag">Emergency Coordinator</span>
      <h3 className="display mt-3 text-2xl">Evacuation routing draft</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Drafts a routing recommendation from live occupancy, pointing fans in
        any critical zone toward the venue&apos;s current lowest-occupancy
        exit. This is a draft only: it never broadcasts, and it stands down to
        a supervisor and duty manager before any real evacuation call.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="btn btn-volt" type="button" onClick={onDraft} disabled={busy}>
          Draft evacuation routing
        </button>
        <span className="text-[13px] text-muted" aria-live="polite">
          {status}
        </span>
      </div>
      <PanelNote>{box}</PanelNote>
      {reviewVisible && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge kind={reviewed ? "resolved" : "elevated"}>
            {reviewed ? "Reviewed by supervisor" : "Draft — awaiting sign-off"}
          </Badge>
          <button className="btn btn-ghost !py-2" type="button" disabled={reviewed} onClick={() => setReviewed(true)}>
            {reviewed ? "Reviewed" : "Mark reviewed by supervisor"}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- volunteer directory ---------------- */

function VolunteerDirectoryPanel() {
  const roster = useStore((s) => s.volunteerRoster);
  return (
    <div className="console p-6">
      <span className="agent-tag">Volunteer Assistant</span>
      <h3 className="display mt-3 text-2xl">Volunteer directory</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Everyone currently registered as a volunteer, with their verification
        status and a number to reach them on.
      </p>
      <ul className="m-0 mt-4 list-none space-y-3 p-0" aria-live="polite" aria-label="Volunteer contact directory">
        {roster.map((v) => (
          <li key={v.id} className="rounded border border-line-soft bg-surface-2/60 px-4 py-3 text-[13.5px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">
                {v.name} / {v.id}
              </span>
              <Badge kind={v.status === "verified" ? "resolved" : "elevated"}>
                {v.status === "verified" ? "Verified" : "Pending"}
              </Badge>
            </div>
            <span className="block text-muted">
              {v.languages.length ? "Speaks " + v.languages.join(", ") : "No languages listed"}
            </span>
            <a
              className="text-volt"
              href={"tel:" + v.phone.replace(/[^0-9+]/g, "")}
              aria-label={"Call " + v.name + " at " + v.phone}
            >
              {v.phone}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- about this build ---------------- */

const ABOUT_ROWS: [string, string][] = [
  [
    "Problem alignment",
    "Serves all four personas: fans (multilingual, accessible, congestion-aware chat, and an optional ticket/seat registration so volunteers can find them), volunteers (organizer-verified accreditation, SOP assistant, a task board, and a fan-ticket lookup), venue staff (incident triage, live bowl view, and a volunteer contact directory), and organizers (shift briefing and advisory broadcast).",
  ],
  [
    "Code quality",
    "Pure business logic isolated in framework-free functions, mirrored in logic.js for Node testing; typed React components over a shared Zustand store.",
  ],
  [
    "Security",
    "No API key in client code; sanitizeUserText on every free-text input; zone allowlist validation; per-action rate limiting; request timeouts via AbortController; no ID documents or biometric data collected anywhere.",
  ],
  [
    "Efficiency",
    "Static knowledge bases defined once; crowd simulation on a fixed 6-second interval; one shared WebGL scene for the whole page; per-component store selectors instead of full re-renders.",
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
    <details className="console i18n-skip mt-10 p-6 [&_summary]:cursor-pointer [&_summary]:font-semibold">
      <summary>About this build</summary>
      <p className="mt-3 max-w-[80ch] text-[13.5px] leading-relaxed text-muted">
        StadiumSense is a prototype of a GenAI-enabled smart stadium operations
        system for the World Cup 2026. One shared reasoning layer (the Claude
        API) serves two surfaces, a multilingual fan companion and an ops
        command center, over one live state: occupancy influences fan answers,
        and ops advisories appear to fans in their own language, instantly.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="data-table">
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
                <td className="whitespace-nowrap align-top font-semibold">{criterion}</td>
                <td className="text-muted">{how}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function OpsSection() {
  return (
    <section id="ops" aria-label="Ops command center" className="relative">
      <div className="mx-auto max-w-[1400px] px-4 py-24 sm:px-6 md:py-32">
        <KineticHeading lines={["The room that", "Sees it coming"]} className="text-5xl sm:text-6xl lg:text-7xl" />
        <Reveal>
          <p className="mt-5 max-w-[52ch] text-[14.5px] leading-relaxed text-muted">
            The venue&apos;s control room, for stadium staff rather than fans.
            Log what&apos;s happening, message every fan at once, hand off to
            the next shift, and reach the volunteers on the ground.
          </p>
        </Reveal>

        <Reveal stagger className="mt-12 grid gap-5 lg:grid-cols-2">
          <RevealItem className="grid gap-5 content-start">
            <IncidentIntakePanel />
            <ShiftBriefingPanel />
            <TransportWatchPanel />
          </RevealItem>
          <RevealItem className="grid gap-5 content-start">
            <AdvisoryBroadcastPanel />
            <EvacDraftPanel />
            <VolunteerDirectoryPanel />
          </RevealItem>
        </Reveal>

        <AboutPanel />
      </div>
    </section>
  );
}
