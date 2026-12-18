"use client";

import { useState } from "react";

const DEFAULT_MESSAGE = "Hi — I'd like more information about StadiumSense.";

/* Sends straight to contact@manishp.dev via /api/contact (Resend) — no
   mailto: link, so nothing depends on the visitor having a mail client
   configured. The message is pre-filled with a reasonable default; visitors
   can send it as-is or edit it first. */
export function ContactForm() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !name.trim() || !message.trim()) {
      setStatus("Enter your name and a message.");
      return;
    }
    setBusy(true);
    setStatus("Sending…");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, fromEmail: fromEmail || undefined, message }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setStatus(data.error || "Could not send the message.");
        return;
      }
      setSent(true);
      setStatus("");
    } catch {
      setStatus("Could not reach the contact service.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button className="text-muted no-underline hover:text-volt" type="button" onClick={() => setOpen(true)}>
        Contact
      </button>
    );
  }

  return (
    <div className="console mt-3 max-w-md p-4">
      {sent ? (
        <p className="m-0 text-[13px] text-z-normal" role="status">
          Sent — thanks, we&apos;ll get back to you.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-3">
          <div className="grid gap-1.5">
            <label className="text-[12px] font-medium" htmlFor="contact-name">
              Your name
            </label>
            <input id="contact-name" className="field" type="text" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <label className="text-[12px] font-medium" htmlFor="contact-email">
              Your email (optional, so we can reply)
            </label>
            <input id="contact-email" className="field" type="email" maxLength={254} value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <label className="text-[12px] font-medium" htmlFor="contact-message">
              Message
            </label>
            <textarea
              id="contact-message"
              className="field resize-none"
              maxLength={1000}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-volt !py-2" type="submit" disabled={busy}>
              Send
            </button>
            <button className="chip" type="button" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <span className="text-[12px] text-muted" aria-live="polite">
              {status}
            </span>
          </div>
        </form>
      )}
    </div>
  );
}
