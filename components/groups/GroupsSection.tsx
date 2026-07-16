"use client";

import { useState } from "react";
import { Reveal } from "@/components/ui/Reveal";
import { Tilt } from "@/components/ui/Tilt";

interface StandingRow {
  rank: number;
  flag: string;
  team: string;
  pld: number;
  pts: number;
  qualifies: boolean;
}

const GROUPS: { letter: string; bg: string; delay?: 1 | 2 | 3; rows: StandingRow[] }[] = [
  {
    letter: "A",
    bg: "var(--g-a)",
    rows: [
      { rank: 1, flag: "🇳🇱", team: "Netherlands", pld: 3, pts: 7, qualifies: true },
      { rank: 2, flag: "🇪🇨", team: "Ecuador", pld: 3, pts: 4, qualifies: true },
      { rank: 3, flag: "🇸🇳", team: "Senegal", pld: 3, pts: 3, qualifies: false },
      { rank: 4, flag: "🇶🇦", team: "Qatar", pld: 3, pts: 1, qualifies: false },
    ],
  },
  {
    letter: "B",
    bg: "var(--g-b)",
    delay: 1,
    rows: [
      { rank: 1, flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", team: "England", pld: 3, pts: 7, qualifies: true },
      { rank: 2, flag: "🇺🇸", team: "USA", pld: 3, pts: 5, qualifies: true },
      { rank: 3, flag: "🇮🇷", team: "IR Iran", pld: 3, pts: 3, qualifies: false },
      { rank: 4, flag: "🏳️", team: "Euro Play Off", pld: 3, pts: 0, qualifies: false },
    ],
  },
  {
    letter: "C",
    bg: "var(--g-c)",
    delay: 2,
    rows: [
      { rank: 1, flag: "🇦🇷", team: "Argentina", pld: 3, pts: 6, qualifies: true },
      { rank: 2, flag: "🇵🇱", team: "Poland", pld: 3, pts: 4, qualifies: true },
      { rank: 3, flag: "🇲🇽", team: "Mexico", pld: 3, pts: 4, qualifies: false },
      { rank: 4, flag: "🇸🇦", team: "Saudi Arabia", pld: 3, pts: 3, qualifies: false },
    ],
  },
  {
    letter: "D",
    bg: "var(--g-d)",
    delay: 3,
    rows: [
      { rank: 1, flag: "🇫🇷", team: "France", pld: 3, pts: 6, qualifies: true },
      { rank: 2, flag: "🇦🇺", team: "Australia", pld: 3, pts: 6, qualifies: true },
      { rank: 3, flag: "🇹🇳", team: "Tunisia", pld: 3, pts: 4, qualifies: false },
      { rank: 4, flag: "🇩🇰", team: "Denmark", pld: 3, pts: 1, qualifies: false },
    ],
  },
];

/* Group / knockout cards, redesigned after a stacked mobile-card deck
   reference: two dimmed "ghost" cards peek out behind the front cover, the
   cover carries a huge index number in the group's tint, and a tap flips
   the whole card over (3D rotateY) to reveal the standings table on the
   back — mirroring the cover-to-detail swipe transition in the reference. */
export function GroupsSection() {
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const toggle = (letter: string) => setFlipped((f) => ({ ...f, [letter]: !f[letter] }));

  return (
    <section className="inner groups-wrap" id="groups" aria-label="Group and knockout">
      <div className="groups-head">
        <Reveal as="h2" className="sec-head">
          <span className="tone">Group</span> <span className="and-word">and</span>
          <br />
          Knockout
        </Reveal>
      </div>

      <div className="groups-grid">
        {GROUPS.map(({ letter, bg, delay, rows }, i) => {
          const isFlipped = !!flipped[letter];
          return (
            <Tilt key={letter} className="group-deck" delay={delay}>
              <div className="deck-ghost deck-ghost-2" style={{ backgroundColor: bg }} aria-hidden="true" />
              <div className="deck-ghost deck-ghost-1" style={{ backgroundColor: bg }} aria-hidden="true" />

              <div className="group-flip-wrap">
                <div className={"group-flip" + (isFlipped ? " is-flipped" : "")}>
                  <button
                    type="button"
                    className="group-face group-face-front"
                    style={{ backgroundColor: bg }}
                    onClick={() => toggle(letter)}
                    aria-expanded={isFlipped}
                    aria-label={`Group ${letter} — show standings`}
                  >
                    <span className="group-index">{String(i + 1).padStart(2, "0")}</span>
                    <span className="group-face-bottom">
                      <svg className="shield-crest" viewBox="0 0 44 50" aria-hidden="true">
                        <path
                          d="M22 1 L41 8 L41 24 Q41 40 22 49 Q3 40 3 24 L3 8 Z"
                          fill="rgba(255,255,255,0.16)"
                          stroke="rgba(255,255,255,0.6)"
                          strokeWidth="1.5"
                        />
                        <text
                          x="22"
                          y="32"
                          textAnchor="middle"
                          fontFamily="Poppins, sans-serif"
                          fontWeight="800"
                          fontSize="21"
                          fill="#fff"
                        >
                          {letter}
                        </text>
                      </svg>
                      <span className="shield-label">Group {letter}</span>
                      <span className="group-cta">View standings ›</span>
                    </span>
                  </button>

                  <div className="group-face group-face-back">
                    <div className="st-head">
                      <span></span>
                      <span></span>
                      <span className="st-team">Team</span>
                      <span className="st-pld">Pld</span>
                      <span className="st-pts">Pts</span>
                    </div>
                    <ul className="standings">
                      {rows.map((r) => (
                        <li key={r.team} className={r.qualifies ? "qualifies" : undefined}>
                          <span className="st-rank">{r.rank}</span>
                          <span className="flag" aria-hidden="true">
                            {r.flag}
                          </span>
                          <span className="st-team">{r.team}</span>
                          <span className="st-pld">{r.pld}</span>
                          <span className="st-pts">{r.pts}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="shield-note">
                      <span className="chev" aria-hidden="true">
                        ▸▸
                      </span>
                      Top 2 advance to the Round of 16
                    </p>
                    <button
                      type="button"
                      className="group-back-close"
                      onClick={() => toggle(letter)}
                      aria-label={`Group ${letter} — back to cover`}
                    >
                      ×
                    </button>
                  </div>
                </div>
              </div>
            </Tilt>
          );
        })}
      </div>
    </section>
  );
}
