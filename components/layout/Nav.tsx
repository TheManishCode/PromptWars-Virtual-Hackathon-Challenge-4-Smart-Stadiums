"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { translatePage } from "@/lib/i18n";

/* First-visit language nudge: suggest switching only when the browser's own
   language differs from the (default English) selection and maps to one of
   the seven we support — never re-prompts once dismissed or switched. */
const LANG_BANNER_DISMISSED_KEY = "stadiumsense-lang-banner-dismissed";
const NAV_LANG_BY_BCP47: Record<string, string> = {
  es: "Spanish", pt: "Portuguese", fr: "French", hi: "Hindi", ja: "Japanese", ar: "Arabic",
};
const NATIVE_NAME: Record<string, string> = {
  Spanish: "Español", Portuguese: "Português", French: "Français", Hindi: "हिंदी", Japanese: "日本語", Arabic: "العربية",
};

function detectSuggestedLanguage(current: string): string | null {
  try {
    if (localStorage.getItem(LANG_BANNER_DISMISSED_KEY)) return null;
  } catch {
    return null;
  }
  if (current !== "English") return null;
  const primary = (navigator.language || "").slice(0, 2).toLowerCase();
  return NAV_LANG_BY_BCP47[primary] ?? null;
}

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
  // Lazy initializer, not an effect: this must read the browser/localStorage
  // exactly once against the language in place at first render, not re-fire
  // on every later language change.
  const [suggestedLanguage, setSuggestedLanguage] = useState<string | null>(() => detectSuggestedLanguage(language));

  function dismissLanguageBanner() {
    try {
      localStorage.setItem(LANG_BANNER_DISMISSED_KEY, "1");
    } catch {
      /* private mode — banner just won't stay dismissed across reloads */
    }
    setSuggestedLanguage(null);
  }

  function acceptSuggestedLanguage() {
    if (!suggestedLanguage) return;
    setLanguage(suggestedLanguage);
    translatePage(suggestedLanguage, setTranslateStatus);
    dismissLanguageBanner();
  }

  return (
    <header className="sticky top-0 z-[80] border-b border-line bg-pitch/85 backdrop-blur-md">
      <nav
        aria-label="Primary"
        className="mx-auto flex min-h-16 max-w-[1800px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 sm:px-6"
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

        <span className="flex flex-1 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[13.5px]">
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
          <button
            className="chip"
            aria-pressed={highContrast}
            onClick={toggleHighContrast}
          >
            High contrast
          </button>
        </span>
      </nav>

      {suggestedLanguage && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-line bg-surface-2 px-4 py-2 text-[13px]" role="status">
          <span>Continue in {NATIVE_NAME[suggestedLanguage] ?? suggestedLanguage}?</span>
          <button className="chip !py-1" type="button" onClick={acceptSuggestedLanguage}>
            {NATIVE_NAME[suggestedLanguage] ?? suggestedLanguage}
          </button>
          <button className="chip !py-1" type="button" onClick={dismissLanguageBanner}>
            No thanks
          </button>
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
