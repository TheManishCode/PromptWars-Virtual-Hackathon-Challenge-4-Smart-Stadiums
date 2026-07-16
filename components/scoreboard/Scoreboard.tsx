"use client";

import { useStore } from "@/lib/store";
import { Tilt } from "@/components/ui/Tilt";
import { TrophySmall } from "@/components/svg/decorative";
import { useGlBridge } from "@/hooks/useGlBridge";
import { GhostGLCanvas } from "@/components/three/HeroGL";

const CARD_META = [
  { bg: "var(--g-a)", venue: "Meridian Field", flags: ["🇲🇽", "🇧🇷"] },
  { bg: "var(--g-b)", venue: "Harbor Stadium", flags: ["🇺🇸", "🇯🇵"] },
  { bg: "var(--g-c)", venue: "Summit Park", flags: ["🇫🇷", "🇦🇷"] },
];

export function Scoreboard() {
  const matches = useStore((s) => s.matches);
  const glBridge = useGlBridge();

  return (
    <section className="score-area inner" aria-label="Live scoreboard">
      <div className="ghost-word" id="ghost-word" aria-hidden="true">
        Meridian
      </div>
      {glBridge && <GhostGLCanvas />}

      <nav className="tabs-row" aria-label="Match views">
        <a className="tab active" href="#main" aria-current="true">
          <span className="tab-eyebrow">Live</span>
          <span className="tab-label">Score board</span>
        </a>
        <a className="tab" href="#groups">
          <span className="tab-eyebrow">Upcoming</span>
          <span className="tab-label">Matches</span>
        </a>
        <a className="tab" href="#groups">
          <span className="tab-eyebrow">FIFA&apos;26</span>
          <span className="tab-label">Point Table</span>
        </a>
        <a className="tab" href="#groups">
          <span className="tab-eyebrow">Groups</span>
          <span className="tab-label">Match Fixtures</span>
        </a>
        <a className="tab" href="#news">
          <span className="tab-eyebrow">Finished</span>
          <span className="tab-label">Matches</span>
        </a>
      </nav>

      <div className="match-grid">
        {matches.map((m, i) => {
          const meta = CARD_META[i];
          return (
            <Tilt
              key={i}
              className="match-card"
              delay={i === 0 ? undefined : (i as 1 | 2)}
              style={{ background: meta.bg }}
              {...(i === 0 ? { role: "group", "aria-label": "Live match score" } : {})}
            >
              <div className="mc-top">
                <span className="mc-live">
                  <span className="live-dot" aria-hidden="true" />
                  <span className="i18n-skip">{m.live ? "LIVE" : "FULL TIME"}</span>
                </span>
                <span className="mc-min i18n-skip">{m.live ? m.minute + "'" : "90'"}</span>
              </div>
              <div className="mc-clash" aria-hidden="true">
                <span className="flag">{meta.flags[0]}</span>
                <span className="vs">VS</span>
                <span className="flag">{meta.flags[1]}</span>
              </div>
              <div className="mc-teams-row">
                <div className="mc-team">
                  <span className="code i18n-skip">{m.home}</span>
                  <span className="pts i18n-skip">{m.scoreH}</span>
                </div>
                <div className="mc-team">
                  <span className="code i18n-skip">{m.away}</span>
                  <span className="pts i18n-skip">{m.scoreA}</span>
                </div>
              </div>
              {i === 0 && (
                <p className="sr-only i18n-skip">
                  {m.scoreH} – {m.scoreA}
                </p>
              )}
              <p className="mc-venue">{meta.venue}</p>
              <p className="mc-report">Match Report ▸</p>
            </Tilt>
          );
        })}

        <Tilt className="more-card" delay={3}>
          <TrophySmall />
          <p>
            More
            <br />
            Matches
          </p>
          <a className="circle-arrow" href="#groups" aria-label="See more matches">
            ›
          </a>
        </Tilt>
      </div>
    </section>
  );
}
