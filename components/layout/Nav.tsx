"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { translatePage } from "@/lib/i18n";
import { LogoMark } from "@/components/svg/decorative";

export function Nav() {
  const language = useStore((s) => s.language);
  const setLanguage = useStore((s) => s.setLanguage);
  const simpleLanguage = useStore((s) => s.simpleLanguage);
  const toggleSimpleLanguage = useStore((s) => s.toggleSimpleLanguage);
  const highContrast = useStore((s) => s.highContrast);
  const toggleHighContrast = useStore((s) => s.toggleHighContrast);

  const [announce, setAnnounce] = useState("");
  const [translateStatus, setTranslateStatus] = useState("");

  return (
    <>
      <nav className="topnav" aria-label="Primary">
        <span className="logo">
          <LogoMark />
          <span className="logo-text">
            StadiumSense AI<small>Meridian 2026</small>
          </span>
        </span>
        <span className="nav-links">
          <a href="#stadiums">Venues</a>
          <a href="#pulse">Live pulse</a>
          <a href="#teams">Teams</a>
          <a href="#tickets">Tickets</a>
          <a href="#fan">Fan zone</a>
          <a href="#ops">Ops center</a>
          <a href="#news">News</a>
        </span>
        <a className="buy-btn" href="#volunteer">
          Volunteer With Us
        </a>
      </nav>

      <div className="util-row">
        <label className="sr-only" htmlFor="lang-select">
          Language
        </label>
        <select
          id="lang-select"
          value={language}
          onChange={(e) => {
            setLanguage(e.target.value);
            translatePage(e.target.value, setTranslateStatus);
          }}
        >
          <option value="English">English</option>
          <option value="Spanish">Español</option>
          <option value="Portuguese">Português</option>
          <option value="French">Français</option>
          <option value="Hindi">हिंदी</option>
          <option value="Japanese">日本語</option>
          <option value="Arabic">العربية</option>
        </select>
        <button
          className="toggle-btn"
          aria-pressed={simpleLanguage}
          onClick={() => {
            toggleSimpleLanguage();
            setAnnounce(
              !simpleLanguage
                ? "Simple language on — new Fan Companion and SOP assistant replies will use short sentences and plain words."
                : "Simple language off."
            );
          }}
        >
          Simple language
        </button>
        <button className="toggle-btn" aria-pressed={highContrast} onClick={toggleHighContrast}>
          High contrast
        </button>
        <span className="sr-only" aria-live="polite">
          {announce}
        </span>
        <span className="status-note i18n-skip" aria-live="polite" style={{ maxWidth: 180 }}>
          {translateStatus}
        </span>
      </div>
    </>
  );
}
