"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { translatePage } from "@/lib/i18n";

const LINKS: { href: string; label: string }[] = [
  { href: "#scores", label: "Matches" },
  { href: "#pulse", label: "Live pulse" },
  { href: "#teams", label: "Teams" },
  { href: "#tickets", label: "Tickets" },
  { href: "#fan", label: "Fan zone" },
  { href: "#volunteers", label: "Volunteers" },
  { href: "#ops", label: "Ops" },
];

export function Nav() {
  const language = useStore((s) => s.language);
  const setLanguage = useStore((s) => s.setLanguage);
  const simpleLanguage = useStore((s) => s.simpleLanguage);
  const toggleSimpleLanguage = useStore((s) => s.toggleSimpleLanguage);
  const highContrast = useStore((s) => s.highContrast);
  const toggleHighContrast = useStore((s) => s.toggleHighContrast);

  const [announce, setAnnounce] = useState("");
  const [translateStatus, setTranslateStatus] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-[80] border-b border-line bg-pitch/85 backdrop-blur-md">
      <nav
        aria-label="Primary"
        className="mx-auto flex h-16 max-w-[1400px] items-center gap-6 px-4 sm:px-6"
      >
        <a href="#hero" className="flex items-center gap-2.5 no-underline">
          <span aria-hidden="true" className="blade inline-block h-5 w-5 bg-volt" />
          <span className="display whitespace-nowrap text-[17px] tracking-wide text-ink">
            StadiumSense
            <span className="ml-2 hidden font-mono text-[10px] font-semibold tracking-[0.18em] text-muted sm:inline">
              MERIDIAN 26
            </span>
          </span>
        </a>

        <span className="hidden flex-1 items-center justify-center gap-5 text-[13.5px] lg:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-muted no-underline transition-colors hover:text-volt"
            >
              {l.label}
            </a>
          ))}
        </span>

        <span className="ml-auto flex items-center gap-2 lg:ml-0">
          <label className="sr-only" htmlFor="lang-select">
            Language
          </label>
          <select
            id="lang-select"
            className="field i18n-skip !w-auto !py-1.5 text-[13px]"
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
            className="chip hidden sm:inline-flex"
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
          <button
            className="chip hidden sm:inline-flex"
            aria-pressed={highContrast}
            onClick={toggleHighContrast}
          >
            High contrast
          </button>

          <button
            className="chip lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            Menu
          </button>
        </span>
      </nav>

      {menuOpen && (
        <div id="mobile-menu" className="border-t border-line px-4 py-3 lg:hidden">
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
            {LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="text-muted no-underline hover:text-volt"
                onClick={() => setMenuOpen(false)}
              >
                {l.label}
              </a>
            ))}
          </div>
          <div className="mt-3 flex gap-2 sm:hidden">
            <button
              className="chip"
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
            <button className="chip" aria-pressed={highContrast} onClick={toggleHighContrast}>
              High contrast
            </button>
          </div>
        </div>
      )}

      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
      <span aria-live="polite" className="i18n-skip">
        {translateStatus ? (
          <span className="fixed right-4 top-20 z-[85] rounded bg-surface-2 px-3 py-1.5 font-mono text-[11px] text-muted">
            {translateStatus}
          </span>
        ) : null}
      </span>
    </header>
  );
}
