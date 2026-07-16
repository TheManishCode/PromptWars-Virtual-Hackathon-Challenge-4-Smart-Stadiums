"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Reveal } from "@/components/ui/Reveal";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText } from "@/lib/logic.js";

export function TicketsSection() {
  const registerTicket = useStore((s) => s.registerTicket);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [seat, setSeat] = useState("");
  const [order, setOrder] = useState("");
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
    registerTicket({ name: cleanName, phone: cleanPhone, seatDetails, orderRef });
    setName("");
    setPhone("");
    setSeat("");
    setOrder("");
    setStatus("Saved — a volunteer can look this up by your name or order reference if you need help.");
  };

  return (
    <section className="inner tickets-wrap" id="tickets" aria-label="Tickets">
      <div className="news-top">
        <Reveal as="h2" className="sec-head">
          Get
          <br />
          <span className="tone">Tickets</span>
        </Reveal>
        <Reveal as="p" className="blurb" delay={1}>
          Ticket sales happen on the official portal, not here. Buy there, then register your seat below so a volunteer
          can find and help you quickly if you ever need it.
        </Reveal>
      </div>

      <div className="two-col-grid">
        <div>
          <Reveal className="panel">
            <h3>Buy on the official ticket portal</h3>
            <p className="sub">
              This app doesn&apos;t sell tickets — that already exists and is handled by the tournament&apos;s official
              system. Use the link below.
            </p>
            <div className="form-actions" style={{ marginTop: 4 }}>
              {/* FRONTEND TODO / CONFIG: swap this placeholder href for the real
                  official ticketing URL once it's known. */}
              <a className="wine-btn" href="#" target="_blank" rel="noopener noreferrer">
                Official ticket portal ↗
              </a>
              <span className="status-note">Placeholder link — opens the real ticket site once configured.</span>
            </div>
          </Reveal>
        </div>

        <div>
          <Reveal className="panel" delay={1}>
            <h3>Register your ticket details</h3>
            <p className="sub">
              Optional. Save your seat and a contact number so a verified volunteer can identify and assist you on
              match day — this is not a purchase, and no payment details are collected.
            </p>
            <form onSubmit={onSubmit}>
              <div className="form-row">
                <label htmlFor="ticket-reg-name">Name</label>
                <input
                  id="ticket-reg-name"
                  type="text"
                  maxLength={60}
                  placeholder="Your name"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="form-row">
                <label htmlFor="ticket-reg-phone">Contact phone</label>
                <input
                  id="ticket-reg-phone"
                  type="tel"
                  maxLength={30}
                  placeholder="e.g. +1 555-0110"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="form-row">
                <label htmlFor="ticket-reg-seat">Seat details</label>
                <input
                  id="ticket-reg-seat"
                  type="text"
                  maxLength={80}
                  placeholder="e.g. Section 114, Row 6, Seat 12"
                  value={seat}
                  onChange={(e) => setSeat(e.target.value)}
                />
              </div>
              <div className="form-row">
                <label htmlFor="ticket-reg-order">Order / confirmation reference</label>
                <input
                  id="ticket-reg-order"
                  type="text"
                  maxLength={40}
                  placeholder="e.g. MRD-88213"
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                />
              </div>
              <div className="form-actions">
                <button className="wine-btn" type="submit">
                  Save my ticket details
                </button>
                <span className="status-note" aria-live="polite">
                  {status}
                </span>
              </div>
            </form>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
