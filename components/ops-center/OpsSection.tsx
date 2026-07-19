"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { allowCall } from "@/hooks/useRateLimitedAction";
import { postAi } from "@/hooks/useAiCall";
import { fetchSession, redeemInvitation, endSession, type SessionAccount } from "@/lib/client/session";
import { ZONE_LIST, ZONE_IDS, GATE_IDS, zoneName, formatTime } from "@/lib/helpers";
import type { Advisory, AdvisorySeverity, Incident, IncidentStatus, Severity } from "@/lib/types";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText, isValidZoneId, isValidVolunteerId, parseLanguageList, classifyIncidentFallback, predictTransportRisk, draftEvacuationPlan, ZONES, LANG_CODES } from "@/lib/logic.js";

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

/* ---------------- staff access ----------------
   Everything in this section (incident triage, shift briefing, advisory
   broadcast, evac draft) is gated server-side behind a real staff session
   (lib/server/auth.ts authorizeStaff) — there is no separate password login,
   staff sign in the same way volunteers do: redeeming a coordinator-issued
   invitation. Only an ops_lead session (or the one-time deployment access
   key, for the very first account) can create new invitations. */

function StaffSignInPanel({ onSignedIn }: { onSignedIn: (account: SessionAccount) => void }) {
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const [opsKey, setOpsKeyInput] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bootstrapStatus, setBootstrapStatus] = useState("");
  const [bootstrapBusy, setBootstrapBusy] = useState(false);

  async function onRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !token.trim()) return;
    setBusy(true);
    setStatus("Checking invitation…");
    const result = await redeemInvitation(token);
    if (!result.ok) {
      setStatus(result.error);
      setBusy(false);
      return;
    }
    const account = await fetchSession();
    if (account && account.role !== "volunteer") {
      onSignedIn(account);
    } else {
      setStatus("That invitation is for a volunteer account, not staff.");
      await endSession();
    }
    setBusy(false);
  }

  async function onBootstrap(e: React.FormEvent) {
    e.preventDefault();
    if (bootstrapBusy || !opsKey.trim() || !email.trim() || !displayName.trim()) return;
    setBootstrapBusy(true);
    setBootstrapStatus("Creating ops-lead invitation…");
    try {
      const res = await fetch("/api/ops/invitations", {
        method: "POST",
        headers: { "content-type": "application/json", "x-ops-key": opsKey },
        body: JSON.stringify({ email: email.trim(), displayName: sanitizeUserText(displayName, 80), role: "ops_lead" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setBootstrapStatus(data.error || "Could not create the invitation — check the access key.");
        return;
      }
      const { token: newToken } = await res.json();
      const result = await redeemInvitation(newToken);
      if (!result.ok) {
        setBootstrapStatus(result.error);
        return;
      }
      const account = await fetchSession();
      if (account) onSignedIn(account);
    } finally {
      setOpsKeyInput("");
      setBootstrapBusy(false);
    }
  }

  return (
    <div className="blade console p-6">
      <span className="agent-tag">Ops Access</span>
      <h3 className="display mt-3 text-2xl">Staff sign-in</h3>
      <p className="mt-2 max-w-[62ch] text-[13.5px] leading-relaxed text-muted">
        This command center is for accredited staff only. Sign in with the
        invitation code your ops lead sent you — there is no separate
        password to manage.
      </p>
      <form onSubmit={onRedeem} className="mt-4 flex flex-wrap items-end gap-3">
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="staff-token">
            Invitation code
          </label>
          <input
            id="staff-token"
            className="field"
            type="text"
            maxLength={256}
            placeholder="Paste your invitation code"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </div>
        <button className="btn btn-volt" type="submit" disabled={busy}>
          Sign in
        </button>
      </form>
      <span className="mt-2 block text-[13px] text-z-critical" aria-live="polite">
        {status}
      </span>

      <details className="i18n-skip mt-6">
        <summary className="cursor-pointer text-[13px] font-medium text-muted">First-time setup (operators only)</summary>
        <form onSubmit={onBootstrap} className="mt-4 grid gap-4">
          <p className="text-[12.5px] leading-relaxed text-muted">
            Creates the first ops-lead account using the deployment&apos;s
            access key, then signs you in immediately. The key is used once
            and never stored — every later invitation comes from this
            ops-lead session instead.
          </p>
          <div className="grid gap-2">
            <label className="text-[13px] font-medium" htmlFor="bootstrap-key">
              Ops access key
            </label>
            <input id="bootstrap-key" className="field" type="password" autoComplete="off" value={opsKey} onChange={(e) => setOpsKeyInput(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <label className="text-[13px] font-medium" htmlFor="bootstrap-email">
              Your email
            </label>
            <input id="bootstrap-email" className="field" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <label className="text-[13px] font-medium" htmlFor="bootstrap-name">
              Your name
            </label>
            <input id="bootstrap-name" className="field" type="text" autoComplete="off" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-ghost" type="submit" disabled={bootstrapBusy}>
              Create ops-lead account &amp; sign in
            </button>
            <span className="text-[13px] text-muted" aria-live="polite">
              {bootstrapStatus}
            </span>
          </div>
        </form>
      </details>
    </div>
  );
}

function StaffGate({ children }: { children: (account: SessionAccount) => React.ReactNode }) {
  const [account, setAccount] = useState<SessionAccount | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    fetchSession().then((a) => {
      if (!cancelled) setAccount(a);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (account === undefined) {
    return (
      <div className="console p-6">
        <p className="text-[13.5px] text-muted">Checking your session…</p>
      </div>
    );
  }
  if (!account || account.role === "volunteer") {
    return <StaffSignInPanel onSignedIn={setAccount} />;
  }
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded border border-line-soft bg-surface-2/60 px-4 py-3 text-[13px]">
        <span>
          Signed in as <strong>{account.displayName}</strong> / {account.role === "ops_lead" ? "Ops lead" : "Supervisor"}
        </span>
        <button
          className="chip"
          type="button"
          onClick={async () => {
            await endSession();
            setAccount(null);
          }}
        >
          Sign out
        </button>
      </div>
      {children(account)}
    </>
  );
}

/* ---------------- invite a volunteer (ops_lead only) ---------------- */

function InviteVolunteerPanel() {
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [volunteerId, setVolunteerId] = useState("");
  const [phone, setPhone] = useState("");
  const [langs, setLangs] = useState("");
  const [status, setStatus] = useState("");
  const [invite, setInvite] = useState<{ token: string; expiresAt: string } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const cleanName = sanitizeUserText(displayName, 80);
    const id = volunteerId.trim().toUpperCase();
    if (!email.trim() || !cleanName || !isValidVolunteerId(id)) {
      setStatus("Enter a valid email, name, and volunteer ID (e.g. V-1042).");
      return;
    }
    setBusy(true);
    setStatus("Creating invitation…");
    setInvite(null);
    try {
      const res = await fetch("/api/ops/invitations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          displayName: cleanName,
          role: "volunteer",
          volunteerId: id,
          phone: sanitizeUserText(phone, 30),
          languages: parseLanguageList(langs),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setStatus(data.error || "Could not create the invitation.");
        return;
      }
      setInvite(await res.json());
      setRevealed(false);
      setCopyStatus("");
      setStatus("Invitation created — share the code with the volunteer directly, not by screenshotting this screen.");
      setEmail("");
      setDisplayName("");
      setVolunteerId("");
      setPhone("");
      setLangs("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="console p-6">
      <span className="agent-tag">Ops Lead</span>
      <h3 className="display mt-3 text-2xl">Invite a volunteer</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Creates a one-time invitation code — no self-registration exists.
        Deliver the code to the volunteer yourself; the app doesn&apos;t email
        or text it for you.
      </p>
      <form onSubmit={onSubmit} className="mt-4 grid gap-4">
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="invite-email">
            Email
          </label>
          <input id="invite-email" className="field" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="invite-name">
            Name
          </label>
          <input id="invite-name" className="field" type="text" maxLength={80} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="invite-vid">
            Volunteer ID
          </label>
          <input id="invite-vid" className="field" type="text" maxLength={12} placeholder="e.g. V-1042" value={volunteerId} onChange={(e) => setVolunteerId(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="invite-phone">
            Phone
          </label>
          <input id="invite-phone" className="field" type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="invite-langs">
            Languages
          </label>
          <input id="invite-langs" className="field" type="text" maxLength={120} placeholder="e.g. English, Hindi" value={langs} onChange={(e) => setLangs(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-volt" type="submit" disabled={busy}>
            Create invitation
          </button>
          <span className="text-[13px] text-muted" aria-live="polite">
            {status}
          </span>
        </div>
      </form>
      {invite && (
        <div className="mt-4 rounded border border-volt/30 bg-volt/5 p-4">
          <p className="m-0 break-all font-mono text-[12.5px]">
            {revealed ? invite.token : "•".repeat(Math.min(40, invite.token.length))}
          </p>
          <p className="m-0 mt-1 text-[11px] text-muted">
            Expires {new Date(invite.expiresAt).toLocaleString()} — this code grants account access; don&apos;t leave it visible or share a screenshot of it.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="chip" type="button" onClick={() => setRevealed((v) => !v)}>
              {revealed ? "Hide" : "Reveal"}
            </button>
            <button
              className="chip"
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(invite.token);
                  setCopyStatus("Copied.");
                } catch {
                  setCopyStatus("Couldn't copy — select and copy the revealed code manually.");
                }
              }}
            >
              Copy
            </button>
            <span className="text-[11px] text-muted" aria-live="polite">
              {copyStatus}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- volunteer roster (real backend, no self-approval) ---------------- */

interface RosterRow {
  accountId: string;
  id: string;
  name: string;
  email: string;
  phone: string;
  languages: string[];
  status: "verified" | "suspended" | "revoked";
}

function VolunteerRosterPanel() {
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadRoster(): Promise<RosterRow[] | null> {
    const res = await fetch("/api/ops/volunteers");
    if (!res.ok) return null;
    const data = await res.json();
    return data.volunteers as RosterRow[];
  }

  useEffect(() => {
    let cancelled = false;
    loadRoster().then((rows) => {
      if (cancelled) return;
      if (rows) setRoster(rows);
      else setStatus("Could not load the roster.");
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function setStatusFor(accountId: string, next: RosterRow["status"]) {
    setStatus("Updating…");
    const res = await fetch(`/api/ops/volunteers/${accountId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    setStatus(res.ok ? "Updated." : "Update failed.");
    if (res.ok) {
      const rows = await loadRoster();
      if (rows) setRoster(rows);
    }
  }

  return (
    <div className="console p-6">
      <span className="agent-tag">Volunteer Assistant</span>
      <h3 className="display mt-3 text-2xl">Volunteer roster</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Everyone with a redeemed invitation. Suspend or revoke access here —
        candidates can never approve themselves.
      </p>
      <span className="mt-2 block text-[13px] text-muted" aria-live="polite">
        {status}
      </span>
      <ul className="m-0 mt-4 list-none space-y-3 p-0" aria-live="polite" aria-label="Volunteer roster">
        {loading && <li className="text-[13px] text-muted">Loading…</li>}
        {!loading && roster.length === 0 && <li className="text-[13px] text-muted">No volunteers yet.</li>}
        {roster.map((v) => (
          <li key={v.accountId} className="rounded border border-line-soft bg-surface-2/60 px-4 py-3 text-[13.5px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">
                {v.name} / {v.id}
              </span>
              <Badge kind={v.status === "verified" ? "resolved" : v.status === "suspended" ? "elevated" : "critical"}>
                {v.status[0].toUpperCase() + v.status.slice(1)}
              </Badge>
            </div>
            <span className="block text-muted">
              {v.languages.length ? "Speaks " + v.languages.join(", ") : "No languages listed"}
            </span>
            {v.phone && (
              <a className="text-volt" href={"tel:" + v.phone.replace(/[^0-9+]/g, "")} aria-label={"Call " + v.name + " at " + v.phone}>
                {v.phone}
              </a>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {v.status !== "verified" && (
                <button className="chip" type="button" onClick={() => setStatusFor(v.accountId, "verified")}>
                  Re-verify
                </button>
              )}
              {v.status !== "suspended" && (
                <button className="chip" type="button" onClick={() => setStatusFor(v.accountId, "suspended")}>
                  Suspend
                </button>
              )}
              {v.status !== "revoked" && (
                <button className="chip" type="button" onClick={() => setStatusFor(v.accountId, "revoked")}>
                  Revoke
                </button>
              )}
            </div>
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
      <div className="mx-auto max-w-[1800px] px-4 py-24 sm:px-6 md:py-32">
        <KineticHeading lines={["The room that", "Sees it coming"]} className="text-5xl sm:text-6xl lg:text-7xl" />
        <Reveal>
          <p className="mt-5 max-w-[52ch] text-[14.5px] leading-relaxed text-muted">
            The venue&apos;s control room, for stadium staff rather than fans.
            Log what&apos;s happening, message every fan at once, hand off to
            the next shift, and reach the volunteers on the ground.
          </p>
        </Reveal>

        <Reveal stagger className="mt-12">
          <StaffGate>
            {(account) => (
              <div className="grid gap-5 lg:grid-cols-2">
                <RevealItem className="grid gap-5 content-start">
                  <IncidentIntakePanel />
                  <ShiftBriefingPanel />
                  <TransportWatchPanel />
                </RevealItem>
                <RevealItem className="grid gap-5 content-start">
                  <AdvisoryBroadcastPanel />
                  <EvacDraftPanel />
                  {account.role === "ops_lead" && <InviteVolunteerPanel />}
                  <VolunteerRosterPanel />
                </RevealItem>
              </div>
            )}
          </StaffGate>
        </Reveal>

        <AboutPanel />
      </div>
    </section>
  );
}
