"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
import { allowCall } from "@/hooks/useRateLimitedAction";
import { postAi } from "@/hooks/useAiCall";
import { ZONE_LIST, ZONE_IDS, zoneName } from "@/lib/helpers";
import type { TicketRegistration } from "@/lib/types";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText, isValidZoneId, isValidVolunteerId, parseLanguageList } from "@/lib/logic.js";

const TASK_STATUS_LABELS: Record<string, string> = { open: "Open", claimed: "In progress", done: "Done" };

/* ============================================================
   BACKEND TODO — volunteer identity verification
   Everything here is still the original's frontend simulation: the
   "manual review" is a setTimeout, files never leave this tab, and the
   verified status lives in client state. The original source carries the
   full 7-point plan (auth, upload endpoint, KYC vendor, review queue,
   server-owned status, retention, server-side task writes) — that plan
   applies unchanged to these components once a backend exists.
   ============================================================ */

function VolunteerProfilePanel() {
  const profile = useStore((s) => s.volunteerProfile);
  const submitVolunteerProfile = useStore((s) => s.submitVolunteerProfile);
  const markVolunteerVerified = useStore((s) => s.markVolunteerVerified);

  const [modalOpen, setModalOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [modalStatus, setModalStatus] = useState("");
  const [name, setName] = useState("");
  const [volId, setVolId] = useState("");
  const [langs, setLangs] = useState("");
  const [phone, setPhone] = useState("");
  const [govIdName, setGovIdName] = useState("");
  const [selfieName, setSelfieName] = useState("");
  const govIdRef = useRef<HTMLInputElement>(null);
  const selfieRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const reviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function openModal() {
    triggerRef.current = document.activeElement as HTMLElement;
    const p = useStore.getState().volunteerProfile;
    setName(p ? p.name : "");
    setVolId(p ? p.id : "");
    setLangs(p ? p.languages.join(", ") : "");
    setPhone(p ? p.phone : "");
    setGovIdName("");
    setSelfieName("");
    setModalStatus("");
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!modalOpen) return;
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKeydown);
    document.getElementById("vol-modal-name")?.focus();
    return () => document.removeEventListener("keydown", onKeydown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen]);

  function onModalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = sanitizeUserText(name, 60);
    const id = volId.trim();
    const languages = parseLanguageList(langs);
    const cleanPhone = sanitizeUserText(phone, 30);
    const govIdFile = govIdRef.current?.files?.[0];
    const selfieFile = selfieRef.current?.files?.[0];

    if (!cleanName) return setModalStatus("Enter your name.");
    if (!isValidVolunteerId(id)) return setModalStatus("Volunteer ID must look like V-1042 (letters, dash, digits).");
    if (!cleanPhone) return setModalStatus("Enter a phone number or radio channel ops can reach you on.");
    if (!govIdFile) return setModalStatus("Attach a photo or scan of your government ID.");
    if (!selfieFile) return setModalStatus("Attach a selfie.");

    submitVolunteerProfile({
      name: cleanName,
      id: id.toUpperCase(),
      languages,
      phone: cleanPhone,
      govIdFileName: govIdFile.name,
      selfieFileName: selfieFile.name,
      status: "pending",
      submittedMs: Date.now(),
    });
    closeModal();
    setStatus("Submitted for manual review.");

    /* Frontend-only stand-in for the real review queue: auto-approves after
       a short delay so the badge and gating are demoable without a backend. */
    if (reviewTimer.current) clearTimeout(reviewTimer.current);
    reviewTimer.current = setTimeout(() => {
      const p = useStore.getState().volunteerProfile;
      if (p && p.status === "pending") {
        markVolunteerVerified();
        setStatus("Verified — you can now submit and accept tasks.");
      }
    }, 3500);
  }

  const initials = profile
    ? profile.name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase()
    : "";

  return (
    <>
      <Reveal className="panel">
        <h3>Volunteer profile</h3>
        <p className="sub">
          {!profile
            ? "Verify your identity once to submit or accept tasks below."
            : profile.status === "verified"
              ? "Your accreditation is verified — you can submit and accept tasks."
              : "Your documents are with staff for manual review."}
        </p>
        {profile && (
          <div>
            <div className="vol-profile-card">
              <div className="vol-avatar">{initials}</div>
              <div>
                <div className="vol-profile-name">
                  {profile.name} · {profile.id}
                  <span className={"badge " + profile.status}>
                    {profile.status === "verified" ? "✓ Verified Volunteer" : "Pending review"}
                  </span>
                </div>
                <div className="vol-profile-meta">
                  {profile.languages.length ? "Speaks " + profile.languages.join(", ") : "No languages listed"}
                </div>
              </div>
            </div>
          </div>
        )}
        <div className="form-actions">
          <button className="wine-btn" type="button" onClick={openModal}>
            {profile ? "Edit profile" : "Become a verified volunteer"}
          </button>
          <span className="status-note" aria-live="polite">
            {status}
          </span>
        </div>
      </Reveal>

      {/* Volunteer verification popup — NOT a page navigation. */}
      {modalOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="vol-modal-title">
            <button className="modal-close" type="button" aria-label="Close" onClick={closeModal}>
              ✕
            </button>
            <h3 id="vol-modal-title">Become a verified volunteer</h3>
            <p className="sub">
              Government ID + a selfie go to manual review before you get a Verified Volunteer badge. Prototype note:
              no file leaves this browser tab yet — see the code comments for the real upload/review pipeline this
              will call.
            </p>
            <form onSubmit={onModalSubmit}>
              <div className="form-row">
                <label htmlFor="vol-modal-name">Name</label>
                <input id="vol-modal-name" type="text" maxLength={60} placeholder="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="form-row">
                <label htmlFor="vol-modal-id">Volunteer ID</label>
                <input id="vol-modal-id" type="text" maxLength={12} placeholder="e.g. V-1042" autoComplete="off" value={volId} onChange={(e) => setVolId(e.target.value)} />
              </div>
              <div className="form-row">
                <label htmlFor="vol-modal-langs">Languages you speak</label>
                <input id="vol-modal-langs" type="text" maxLength={120} placeholder="e.g. English, Hindi, Spanish" autoComplete="off" value={langs} onChange={(e) => setLangs(e.target.value)} />
              </div>
              <div className="form-row">
                <label htmlFor="vol-modal-phone">Phone or radio channel</label>
                <input id="vol-modal-phone" type="tel" maxLength={30} placeholder="e.g. +1 555-0142 or Channel 4" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <fieldset className="form-row" style={{ border: "none", padding: 0, marginTop: 12 }}>
                <legend style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, padding: 0 }}>Identity documents</legend>
                <div className="form-row" style={{ marginTop: 0 }}>
                  <label htmlFor="vol-modal-govid">Government ID (photo or scan)</label>
                  <input id="vol-modal-govid" type="file" accept="image/*,.pdf" ref={govIdRef} onChange={() => setGovIdName(govIdRef.current?.files?.[0]?.name ?? "")} />
                  <span className="file-note">{govIdName}</span>
                </div>
                <div className="form-row">
                  <label htmlFor="vol-modal-selfie">Selfie</label>
                  <input id="vol-modal-selfie" type="file" accept="image/*" capture="user" ref={selfieRef} onChange={() => setSelfieName(selfieRef.current?.files?.[0]?.name ?? "")} />
                  <span className="file-note">{selfieName}</span>
                </div>
              </fieldset>
              <div className="form-actions">
                <button className="wine-btn" type="submit">
                  Submit for review
                </button>
                <span className="status-note" aria-live="polite">
                  {modalStatus}
                </span>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function TaskSubmitPanel() {
  const submitTask = useStore((s) => s.submitTask);
  const [zoneId, setZoneId] = useState(ZONE_LIST[0].id);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [langs, setLangs] = useState("");
  const [status, setStatus] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const state = useStore.getState();
    if (!(state.volunteerProfile && state.volunteerProfile.status === "verified")) {
      setStatus("Verify your identity above before submitting a task.");
      return;
    }
    const cleanTitle = sanitizeUserText(title, 80);
    const description = sanitizeUserText(desc, 300);
    const languagesNeeded = parseLanguageList(langs);
    if (!isValidZoneId(zoneId, ZONE_IDS) || !cleanTitle) {
      setStatus("Enter a zone and a task title.");
      return;
    }
    submitTask({ zoneId, title: cleanTitle, description, languagesNeeded });
    setTitle("");
    setDesc("");
    setLangs("");
    setStatus("Task posted.");
  }

  return (
    <Reveal className="panel" delay={1}>
      <h3>Submit a task</h3>
      <p className="sub">Post a task for other verified volunteers to accept.</p>
      <form onSubmit={onSubmit}>
        <div className="form-row">
          <label htmlFor="task-zone">Zone</label>
          <select id="task-zone" value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-row">
          <label htmlFor="task-title">Task</label>
          <input id="task-title" type="text" maxLength={80} placeholder="e.g. Guide fans to accessible seating" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="form-row">
          <label htmlFor="task-desc">Details</label>
          <textarea id="task-desc" maxLength={300} rows={2} placeholder="What needs doing, and by when?" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
        <div className="form-row">
          <label htmlFor="task-langs">Languages needed</label>
          <input id="task-langs" type="text" maxLength={120} placeholder="e.g. Hindi, Spanish" value={langs} onChange={(e) => setLangs(e.target.value)} />
        </div>
        <div className="form-actions">
          <button className="wine-btn" type="submit">
            Submit task
          </button>
          <span className="status-note" aria-live="polite">
            {status}
          </span>
        </div>
      </form>
    </Reveal>
  );
}

function TicketLookupPanel() {
  const profile = useStore((s) => s.volunteerProfile);
  const verified = !!(profile && profile.status === "verified");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [results, setResults] = useState<TicketRegistration[]>([]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!verified) return; // defense in depth — the form is hidden for unverified volunteers already
    const q = sanitizeUserText(query, 60).toLowerCase();
    if (!q) {
      setResults([]);
      setStatus("Enter a name or order reference to search.");
      return;
    }
    const matches = useStore
      .getState()
      .ticketRegistrations.filter((r) => r.name.toLowerCase().includes(q) || r.orderRef.toLowerCase().includes(q));
    setResults(matches);
    setStatus(matches.length ? matches.length + " match" + (matches.length === 1 ? "" : "es") + " found." : "No matching registration found.");
  }

  return (
    <Reveal className="panel" delay={2}>
      <h3>Look up a fan&apos;s ticket</h3>
      <p className="sub">
        {verified
          ? "Search by the fan's name or order reference to find their seat and contact number."
          : "Verify your identity above to search fans who've registered their seat and contact details."}
      </p>
      {verified && (
        <form onSubmit={onSubmit}>
          <div className="form-row">
            <label htmlFor="ticket-lookup-query">Search by name or order reference</label>
            <input id="ticket-lookup-query" type="text" maxLength={60} placeholder="e.g. Noah or MRD-88213" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="form-actions">
            <button className="wine-btn" type="submit">
              Search
            </button>
            <span className="status-note" aria-live="polite">
              {status}
            </span>
          </div>
        </form>
      )}
      <ul className="roster-list" aria-live="polite" aria-label="Matching fan ticket registrations">
        {verified &&
          results.map((r) => (
            <li key={r.id}>
              <span className="roster-name">{r.name + (r.orderRef ? " · " + r.orderRef : "")}</span>
              <span className="roster-meta">{r.seatDetails || "No seat details given"}</span>
              <a className="roster-contact" href={"tel:" + r.phone.replace(/[^0-9+]/g, "")} aria-label={"Call " + r.name + " at " + r.phone}>
                {r.phone}
              </a>
            </li>
          ))}
      </ul>
    </Reveal>
  );
}

function TaskBoardPanel() {
  const tasks = useStore((s) => s.volunteerTasks);
  const profile = useStore((s) => s.volunteerProfile);
  const acceptTask = useStore((s) => s.acceptTask);
  const markTaskDone = useStore((s) => s.markTaskDone);
  const [gateNote, setGateNote] = useState("");
  const verified = !!(profile && profile.status === "verified");

  return (
    <Reveal className="panel" delay={1}>
      <h3>Open tasks</h3>
      <p className="sub">
        Accept a task to claim it — your name and languages attach to it for every volunteer to see, and the entry
        updates like a merged diff.
      </p>
      {gateNote && <span className="status-note">{gateNote}</span>}
      <ul className="task-board" aria-live="polite" aria-label="Volunteer task board">
        {tasks.map((task) => (
          <li key={task.id}>
            <div className="task-head">
              <span className="task-pr-id">#{task.id.replace("t-", "")}</span>
              <h4>{task.title}</h4>
              <span className={"badge " + task.status}>{TASK_STATUS_LABELS[task.status] || task.status}</span>
            </div>
            <p className="task-zone">{zoneName(task.zoneId)}</p>
            {task.description && <p className="task-desc">{task.description}</p>}
            {task.languagesNeeded.length > 0 && (
              <div className="lang-tags">
                {task.languagesNeeded.map((lang) => (
                  <span key={lang} className="lang-tag">
                    {lang}
                  </span>
                ))}
              </div>
            )}
            {task.status === "open" ? (
              <div className="task-actions">
                <button
                  className="wine-btn"
                  type="button"
                  aria-label={"Accept task: " + task.title}
                  onClick={() => {
                    if (!verified) {
                      setGateNote("Verify your identity above before accepting a task.");
                      return;
                    }
                    acceptTask(task.id);
                  }}
                >
                  Accept task
                </button>
              </div>
            ) : (
              <>
                <div className="task-diff">
                  <div className="diff-line diff-remove">- assignee: unassigned</div>
                  <div className="diff-line diff-add">
                    {"+ assignee: " + task.assignee!.name + " (" + task.assignee!.volunteerId + ") · speaks " +
                      (task.assignee!.languages.length ? task.assignee!.languages.join(", ") : "—")}
                  </div>
                  {task.status === "done" && (
                    <>
                      <div className="diff-line diff-remove">- status: in progress</div>
                      <div className="diff-line diff-add">+ status: done</div>
                    </>
                  )}
                </div>
                {task.status === "claimed" && verified && profile!.id === task.assignee!.volunteerId && (
                  <div className="task-actions">
                    <button className="wine-btn" type="button" aria-label={"Mark done: " + task.title} onClick={() => markTaskDone(task.id)}>
                      Mark done
                    </button>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </Reveal>
  );
}

interface SopMsg {
  role: "user" | "assistant" | "error";
  text: string;
}

function SopPanel() {
  const [messages, setMessages] = useState<SopMsg[]>([
    { role: "assistant", text: "Ask about any procedure — lost child, medical, severe weather, or evacuation. If in doubt, radio dispatch." },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages]);

  async function askSop(raw: string) {
    const text = sanitizeUserText(raw, 300);
    if (!text || busy) return;
    if (!allowCall("sop-chat", 2500)) return;
    setBusy(true);
    setMessages((m) => [...m, { role: "user", text }, { role: "assistant", text: "…" }]);
    try {
      const { reply } = await postAi<{ reply: string }>("/api/sop-chat", {
        question: text,
        simpleLanguage: useStore.getState().simpleLanguage,
      });
      setMessages((m) => [...m.slice(0, -1), { role: "assistant", text: reply }]);
    } catch {
      setMessages((m) => [
        ...m.slice(0, -1),
        { role: "error", text: "The assistant could not be reached — radio dispatch now for guidance on this situation." },
      ]);
    } finally {
      setBusy(false);
    }
  }

  const submit = () => {
    const value = input;
    setInput("");
    askSop(value);
  };

  return (
    <Reveal className="panel" delay={2}>
      <span className="agent-tag">Volunteer Assistant</span>
      <h3>Volunteer SOP assistant</h3>
      <p className="sub">Fast triage from approved procedures — never invented protocol.</p>
      <div className="chips" style={{ marginTop: 6 }}>
        <button className="chip" onClick={() => askSop("What is the protocol when a lost child is found?")}>
          Lost child
        </button>
        <button className="chip" onClick={() => askSop("What is the protocol for a medical emergency?")}>
          Medical emergency
        </button>
        <button className="chip" onClick={() => askSop("What should I do during severe weather?")}>
          Severe weather
        </button>
        <button className="chip" onClick={() => askSop("What is the evacuation protocol?")}>
          Evacuation
        </button>
      </div>
      <div className="chat-window small i18n-skip" ref={chatRef} role="log" aria-live="polite" aria-label="SOP assistant messages">
        {messages.map((m, i) => (
          <div key={i} className={"msg " + m.role}>
            <p>{m.text}</p>
          </div>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="chat-input-row">
          <label className="sr-only" htmlFor="sop-input">
            Ask the SOP assistant
          </label>
          <textarea
            id="sop-input"
            maxLength={300}
            rows={2}
            placeholder="Ask about a procedure…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <button className="wine-btn" type="submit" style={{ padding: "13px 24px" }} disabled={busy}>
            Ask
          </button>
        </div>
      </form>
    </Reveal>
  );
}

export function VolunteerSection() {
  return (
    <section className="inner volunteer-wrap" id="volunteer" aria-label="Volunteer hub">
      <Reveal as="h2" className="sec-head">
        Volunteer
        <br />
        <span className="tone">Hub</span>
      </Reveal>
      <Reveal as="p" delay={1} style={{ color: "var(--gray)", maxWidth: 560, marginTop: 12, fontSize: "14.5px" }}>
        Get your Verified Volunteer badge, then submit or accept tasks, get fast SOP guidance, and look up a fan&apos;s
        registered seat if they need help finding it.
      </Reveal>

      <VolunteerProfilePanel />

      <div className="two-col-grid">
        <div>
          <TaskSubmitPanel />
          <TicketLookupPanel />
        </div>
        <div>
          <TaskBoardPanel />
          <SopPanel />
        </div>
      </div>
    </section>
  );
}
