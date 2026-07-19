"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { allowCall } from "@/hooks/useRateLimitedAction";
import { postAi } from "@/hooks/useAiCall";
import { ZONE_LIST, ZONE_IDS, zoneName } from "@/lib/helpers";
import type { TicketRegistration } from "@/lib/types";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText, isValidZoneId, isValidVolunteerId, parseLanguageList } from "@/lib/logic.js";

const TASK_STATUS_LABELS: Record<string, string> = { open: "Open", claimed: "In progress", done: "Done" };
const STATUS_BADGE: Record<string, string> = {
  open: "border-volt/50 text-volt",
  claimed: "border-z-elevated/50 text-z-elevated",
  done: "border-z-normal/50 text-z-normal",
};

/* Per the security handoff: volunteers are verified through organizer-issued
   single-use invitations, never by uploading documents. This demo collects
   contact basics only; the pending -> verified step is an explicit,
   clearly-labeled demo control instead of a fake background review. */

function VolunteerProfilePanel() {
  const profile = useStore((s) => s.volunteerProfile);
  const submitVolunteerProfile = useStore((s) => s.submitVolunteerProfile);
  const simulateOrganizerApproval = useStore((s) => s.simulateOrganizerApproval);

  const [modalOpen, setModalOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [modalStatus, setModalStatus] = useState("");
  const [name, setName] = useState("");
  const [volId, setVolId] = useState("");
  const [langs, setLangs] = useState("");
  const [phone, setPhone] = useState("");
  const triggerRef = useRef<HTMLElement | null>(null);

  function openModal() {
    triggerRef.current = document.activeElement as HTMLElement;
    const p = useStore.getState().volunteerProfile;
    setName(p ? p.name : "");
    setVolId(p ? p.id : "");
    setLangs(p ? p.languages.join(", ") : "");
    setPhone(p ? p.phone : "");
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
  }, [modalOpen]);

  function onModalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = sanitizeUserText(name, 60);
    const id = volId.trim();
    const languages = parseLanguageList(langs);
    const cleanPhone = sanitizeUserText(phone, 30);

    if (!cleanName) return setModalStatus("Enter your name.");
    if (!isValidVolunteerId(id)) return setModalStatus("Volunteer ID must look like V-1042 (letters, dash, digits).");
    if (!cleanPhone) return setModalStatus("Enter a phone number or radio channel ops can reach you on.");

    submitVolunteerProfile({
      name: cleanName,
      id: id.toUpperCase(),
      languages,
      phone: cleanPhone,
      status: "pending",
      submittedMs: Date.now(),
    });
    closeModal();
    setStatus("Profile saved. Verification is issued by the organizer — no documents are collected.");
  }

  const initials = profile
    ? profile.name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase()
    : "";

  return (
    <>
      <div className="blade console p-6">
        <h3 className="display text-2xl">Volunteer profile</h3>
        <p className="mt-2 max-w-[62ch] text-[13.5px] leading-relaxed text-muted">
          {!profile
            ? "Register once to submit or accept tasks below. Verification comes from an organizer-issued invitation; this app never asks for ID documents or selfies."
            : profile.status === "verified"
              ? "Your accreditation is verified. You can submit and accept tasks."
              : "Profile saved. Waiting on the organizer's verification."}
        </p>

        {profile && (
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded bg-surface-2 font-mono text-[15px] font-bold text-volt">
              {initials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[14.5px] font-semibold">
                {profile.name} / {profile.id}
                <span
                  className={
                    "rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wide " +
                    (profile.status === "verified"
                      ? "border-z-normal/50 text-z-normal"
                      : "border-z-elevated/50 text-z-elevated")
                  }
                >
                  {profile.status === "verified" ? "Verified volunteer" : "Pending"}
                </span>
              </div>
              <div className="text-[12.5px] text-muted">
                {profile.languages.length ? "Speaks " + profile.languages.join(", ") : "No languages listed"}
              </div>
            </div>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button className="btn btn-volt" type="button" onClick={openModal}>
            {profile ? "Edit profile" : "Register as a volunteer"}
          </button>
          {profile && profile.status === "pending" && (
            <button className="btn btn-ghost" type="button" onClick={simulateOrganizerApproval}>
              Simulate organizer approval (demo)
            </button>
          )}
          <span className="text-[13px] text-muted" aria-live="polite">
            {status}
          </span>
        </div>
      </div>

      {/* Volunteer registration popup — NOT a page navigation. */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-pitch/80 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            className="console relative w-full max-w-md p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vol-modal-title"
          >
            <button className="chip absolute right-4 top-4" type="button" aria-label="Close" onClick={closeModal}>
              Close
            </button>
            <h3 id="vol-modal-title" className="display text-2xl">
              Register as a volunteer
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Contact details only. Accreditation itself is issued by the
              organizer through their roster invitations, so no ID documents,
              selfies, or biometric data are ever uploaded here.
            </p>
            <form onSubmit={onModalSubmit} className="mt-4 grid gap-4">
              <div className="grid gap-2">
                <label className="text-[13px] font-medium" htmlFor="vol-modal-name">
                  Name
                </label>
                <input id="vol-modal-name" className="field" type="text" maxLength={60} placeholder="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <label className="text-[13px] font-medium" htmlFor="vol-modal-id">
                  Volunteer ID
                </label>
                <input id="vol-modal-id" className="field" type="text" maxLength={12} placeholder="e.g. V-1042" autoComplete="off" value={volId} onChange={(e) => setVolId(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <label className="text-[13px] font-medium" htmlFor="vol-modal-langs">
                  Languages you speak
                </label>
                <input id="vol-modal-langs" className="field" type="text" maxLength={120} placeholder="e.g. English, Hindi, Spanish" autoComplete="off" value={langs} onChange={(e) => setLangs(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <label className="text-[13px] font-medium" htmlFor="vol-modal-phone">
                  Phone or radio channel
                </label>
                <input id="vol-modal-phone" className="field" type="tel" maxLength={30} placeholder="e.g. +1 555-0142 or Channel 4" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button className="btn btn-volt" type="submit">
                  Save profile
                </button>
                <span className="text-[13px] text-muted" aria-live="polite">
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
      setStatus("Verify your accreditation above before submitting a task.");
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
    <div className="console p-6">
      <h3 className="display text-2xl">Submit a task</h3>
      <p className="mt-2 text-[13.5px] text-muted">Post a task for other verified volunteers to accept.</p>
      <form onSubmit={onSubmit} className="mt-4 grid gap-4">
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="task-zone">
            Zone
          </label>
          <select id="task-zone" className="field" value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
            {ZONE_LIST.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="task-title">
            Task
          </label>
          <input id="task-title" className="field" type="text" maxLength={80} placeholder="e.g. Guide fans to accessible seating" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="task-desc">
            Details
          </label>
          <textarea id="task-desc" className="field resize-none" maxLength={300} rows={2} placeholder="What needs doing, and by when?" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <label className="text-[13px] font-medium" htmlFor="task-langs">
            Languages needed
          </label>
          <input id="task-langs" className="field" type="text" maxLength={120} placeholder="e.g. Hindi, Spanish" value={langs} onChange={(e) => setLangs(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-volt" type="submit">
            Submit task
          </button>
          <span className="text-[13px] text-muted" aria-live="polite">
            {status}
          </span>
        </div>
      </form>
    </div>
  );
}

/* Ticket lookup follows the backend contract shape: exact order reference
   plus the phone's last four digits, both required — no name-based browsing. */
function TicketLookupPanel() {
  const profile = useStore((s) => s.volunteerProfile);
  const verified = !!(profile && profile.status === "verified");
  const [orderRef, setOrderRef] = useState("");
  const [phoneLast4, setPhoneLast4] = useState("");
  const [status, setStatus] = useState("");
  const [results, setResults] = useState<TicketRegistration[]>([]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!verified) return; // defense in depth — the form is hidden for unverified volunteers already
    const ref = sanitizeUserText(orderRef, 40).toLowerCase();
    const last4 = phoneLast4.replace(/\D/g, "");
    if (!ref || last4.length !== 4) {
      setResults([]);
      setStatus("Enter the exact order reference and the last 4 digits of the fan's phone.");
      return;
    }
    const matches = useStore.getState().ticketRegistrations.filter((r) => {
      const digits = r.phone.replace(/\D/g, "");
      return r.orderRef.toLowerCase() === ref && digits.endsWith(last4);
    });
    setResults(matches);
    setStatus(matches.length ? matches.length + " match" + (matches.length === 1 ? "" : "es") + " found." : "No matching registration found.");
  }

  return (
    <div className="console p-6">
      <h3 className="display text-2xl">Look up a fan&apos;s ticket</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        {verified
          ? "Both fields are required, and they must match exactly — there is no browsing by name."
          : "Verify your accreditation above to look up fans who registered their seat details."}
      </p>
      {verified && (
        <form onSubmit={onSubmit} className="mt-4 grid gap-4">
          <div className="grid gap-2">
            <label className="text-[13px] font-medium" htmlFor="ticket-lookup-ref">
              Order reference
            </label>
            <input id="ticket-lookup-ref" className="field" type="text" maxLength={40} placeholder="e.g. MRD-88213" value={orderRef} onChange={(e) => setOrderRef(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <label className="text-[13px] font-medium" htmlFor="ticket-lookup-phone">
              Last 4 digits of their phone
            </label>
            <input id="ticket-lookup-phone" className="field" type="text" inputMode="numeric" maxLength={4} placeholder="e.g. 0110" value={phoneLast4} onChange={(e) => setPhoneLast4(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-volt" type="submit">
              Search
            </button>
            <span className="text-[13px] text-muted" aria-live="polite">
              {status}
            </span>
          </div>
        </form>
      )}
      <ul className="m-0 mt-4 list-none space-y-3 p-0" aria-live="polite" aria-label="Matching fan ticket registrations">
        {verified &&
          results.map((r) => (
            <li key={r.id} className="rounded border border-line-soft bg-surface-2/70 px-4 py-3 text-[13.5px]">
              <span className="block font-semibold">{r.name + (r.orderRef ? " / " + r.orderRef : "")}</span>
              <span className="block text-muted">{r.seatDetails || "No seat details given"}</span>
              <a className="text-volt" href={"tel:" + r.phone.replace(/[^0-9+]/g, "")} aria-label={"Call " + r.name + " at " + r.phone}>
                {r.phone}
              </a>
            </li>
          ))}
      </ul>
    </div>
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
    <div className="console p-6">
      <h3 className="display text-2xl">Open tasks</h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
        Accept a task to claim it. Your name and languages attach to it for
        every volunteer to see, and the entry updates like a merged diff.
      </p>
      {gateNote && <span className="mt-2 block text-[13px] text-z-elevated">{gateNote}</span>}
      <ul className="m-0 mt-4 list-none space-y-4 p-0" aria-live="polite" aria-label="Volunteer task board">
        {tasks.map((task) => (
          <li key={task.id} className="rounded border border-line-soft bg-surface-2/60 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-muted">#{task.id.replace("t-", "")}</span>
              <h4 className="m-0 flex-1 text-[14.5px] font-semibold">{task.title}</h4>
              <span
                className={
                  "rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wide " +
                  (STATUS_BADGE[task.status] || "border-line text-muted")
                }
              >
                {TASK_STATUS_LABELS[task.status] || task.status}
              </span>
            </div>
            <p className="m-0 mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              {zoneName(task.zoneId)}
            </p>
            {task.description && <p className="m-0 mt-2 text-[13px] leading-relaxed text-muted">{task.description}</p>}
            {task.languagesNeeded.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {task.languagesNeeded.map((lang) => (
                  <span key={lang} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
                    {lang}
                  </span>
                ))}
              </div>
            )}
            {task.status === "open" ? (
              <div className="mt-3">
                <button
                  className="btn btn-ghost"
                  type="button"
                  aria-label={"Accept task: " + task.title}
                  onClick={() => {
                    if (!verified) {
                      setGateNote("Verify your accreditation above before accepting a task.");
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
                <div className="mt-3 rounded bg-pitch/70 p-3 font-mono text-[11.5px] leading-relaxed">
                  <div className="text-z-critical">- assignee: unassigned</div>
                  <div className="text-z-normal">
                    {"+ assignee: " + task.assignee!.name + " (" + task.assignee!.volunteerId + ") / speaks " +
                      (task.assignee!.languages.length ? task.assignee!.languages.join(", ") : "none listed")}
                  </div>
                  {task.status === "done" && (
                    <>
                      <div className="text-z-critical">- status: in progress</div>
                      <div className="text-z-normal">+ status: done</div>
                    </>
                  )}
                </div>
                {task.status === "claimed" && verified && profile!.id === task.assignee!.volunteerId && (
                  <div className="mt-3">
                    <button className="btn btn-ghost" type="button" aria-label={"Mark done: " + task.title} onClick={() => markTaskDone(task.id)}>
                      Mark done
                    </button>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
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
    <div className="console p-6">
      <span className="agent-tag">Volunteer Assistant</span>
      <h3 className="display mt-3 text-2xl">SOP assistant</h3>
      <p className="mt-2 text-[13.5px] text-muted">Fast triage from approved procedures — never invented protocol.</p>
      <div className="mt-3 flex flex-wrap gap-2">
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
      <div
        ref={chatRef}
        role="log"
        aria-live="polite"
        aria-label="SOP assistant messages"
        className="i18n-skip mt-4 h-44 space-y-3 overflow-y-auto rounded border border-line-soft bg-pitch/60 p-4"
      >
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={
                "max-w-[85%] rounded px-3 py-2 text-[13.5px] leading-relaxed " +
                (m.role === "user"
                  ? "bg-volt text-pitch"
                  : m.role === "error"
                    ? "border border-z-critical/50 bg-surface-2 text-z-critical"
                    : "bg-surface-2 text-ink")
              }
            >
              <p className="m-0">{m.text}</p>
            </div>
          </div>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="mt-3 flex items-end gap-2">
          <label className="sr-only" htmlFor="sop-input">
            Ask the SOP assistant
          </label>
          <textarea
            id="sop-input"
            className="field flex-1 resize-none"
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
          <button className="btn btn-volt" type="submit" disabled={busy}>
            Ask
          </button>
        </div>
      </form>
    </div>
  );
}

export function VolunteerSection() {
  return (
    <section id="volunteers" aria-label="Volunteer hub" className="relative">
      <div className="mx-auto max-w-[1800px] px-4 py-24 sm:px-6 md:py-32">
        <KineticHeading lines={["The people", "In volt vests"]} className="text-5xl sm:text-6xl lg:text-7xl" />
        <Reveal>
          <p className="mt-5 max-w-[52ch] text-[14.5px] leading-relaxed text-muted">
            Register your volunteer profile, then submit or accept tasks, get
            fast SOP guidance, and look up a fan&apos;s registered seat when
            they need help finding it.
          </p>
        </Reveal>

        <Reveal stagger className="mt-12 grid gap-5">
          <RevealItem>
            <VolunteerProfilePanel />
          </RevealItem>
          <div className="grid gap-5 lg:grid-cols-2">
            <RevealItem className="grid gap-5">
              <TaskSubmitPanel />
              <TicketLookupPanel />
            </RevealItem>
            <RevealItem className="grid gap-5">
              <TaskBoardPanel />
              <SopPanel />
            </RevealItem>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
