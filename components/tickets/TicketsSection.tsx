"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText } from "@/lib/logic.js";

const OFFICIAL_TICKETS_URL = "https://www.fifa.com/en/tickets";

export function TicketsSection() {
  const registerTicket = useStore((s) => s.registerTicket);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [seat, setSeat] = useState("");
  const [order, setOrder] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState("");

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeUserText(name, 60);
    const cleanPhone = sanitizeUserText(phone, 30);
    const seatDetails = sanitizeUserText(seat, 80);
    const orderRef = sanitizeUserText(order, 40);
    if (!cleanName || !cleanPhone) {
      setStatus("Enter at least your name and a contact phone.");
      return;
    }
    if (!consent) {
      setStatus("Please confirm the consent checkbox first.");
      return;
    }
    registerTicket({ name: cleanName, phone: cleanPhone, seatDetails, orderRef });
    setName("");
    setPhone("");
    setSeat("");
    setOrder("");
    setConsent(false);
    setStatus("Saved. A verified volunteer can look this up by your order reference if you need help.");
  };

  return (
    <section id="tickets" aria-label="Tickets" className="relative">
      <div className="mx-auto max-w-[1800px] px-4 py-24 sm:px-6 md:py-32">
        <KineticHeading lines={["Your seat,", "Covered"]} className="text-5xl sm:text-6xl lg:text-7xl" />

        <div className="mt-12 grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          <Reveal>
            <div className="blade console flex h-full flex-col p-7">
              <h3 className="display text-2xl">Buy on the official portal</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">
                This app does not sell tickets. Sales run on the tournament&apos;s
                official system; buy there, then come back and register your
                seat so a volunteer can help you fast on match day.
              </p>
              <div className="mt-auto pt-6">
                <a
                  className="btn btn-volt"
                  href={OFFICIAL_TICKETS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Official ticket portal
                </a>
              </div>
            </div>
          </Reveal>

          <Reveal>
            <div className="console p-7">
              <h3 className="display text-2xl">Register your ticket details</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">
                Optional, and not a purchase. No payment details are collected.
              </p>
              <form onSubmit={onSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <label className="text-[13px] font-medium" htmlFor="ticket-reg-name">
                    Name
                  </label>
                  <input
                    id="ticket-reg-name"
                    className="field"
                    type="text"
                    maxLength={60}
                    placeholder="Your name"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <label className="text-[13px] font-medium" htmlFor="ticket-reg-phone">
                    Contact phone
                  </label>
                  <input
                    id="ticket-reg-phone"
                    className="field"
                    type="tel"
                    maxLength={30}
                    placeholder="e.g. +1 555-0110"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <label className="text-[13px] font-medium" htmlFor="ticket-reg-seat">
                    Seat details
                  </label>
                  <input
                    id="ticket-reg-seat"
                    className="field"
                    type="text"
                    maxLength={80}
                    placeholder="e.g. Section 114, Row 6, Seat 12"
                    value={seat}
                    onChange={(e) => setSeat(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <label className="text-[13px] font-medium" htmlFor="ticket-reg-order">
                    Order reference
                  </label>
                  <input
                    id="ticket-reg-order"
                    className="field"
                    type="text"
                    maxLength={40}
                    placeholder="e.g. MRD-88213"
                    value={order}
                    onChange={(e) => setOrder(e.target.value)}
                  />
                </div>

                <label className="flex items-start gap-3 text-[13px] leading-relaxed text-muted sm:col-span-2">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-[var(--volt)]"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  <span>
                    I agree that these details are visible to verified volunteers
                    for match-day assistance and are deleted automatically after
                    the retention period. In this demo they are stored only in
                    this browser.
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                  <button className="btn btn-volt" type="submit">
                    Save my ticket details
                  </button>
                  <span className="text-[13px] text-muted" aria-live="polite">
                    {status}
                  </span>
                </div>
              </form>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
