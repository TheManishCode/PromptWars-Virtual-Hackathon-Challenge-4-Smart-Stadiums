"use client";

import { useStore } from "@/lib/store";
import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { TiltCard } from "@/components/ui/TiltCard";
import { KineticHeading } from "@/components/ui/KineticHeading";

const CARD_META = [
  { venue: "Meridian Field", accent: true },
  { venue: "Harbor Stadium", accent: false },
  { venue: "Summit Park", accent: false },
];

export function Scoreboard() {
  const matches = useStore((s) => s.matches);

  return (
    <section id="scores" aria-label="Live scoreboard" className="relative">
      <div className="mx-auto max-w-[1400px] px-4 py-24 sm:px-6 md:py-32">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <KineticHeading lines={["Matchday", "Live"]} className="text-5xl sm:text-6xl lg:text-7xl" />
          <a href="#groups" className="btn btn-ghost">
            All fixtures
          </a>
        </div>

        <Reveal stagger className="grid gap-4 md:grid-cols-3">
          {matches.map((m, i) => {
            const meta = CARD_META[i];
            return (
              <RevealItem key={meta.venue}>
                <TiltCard
                  className={
                    "blade console h-full p-6 " +
                    (meta.accent
                      ? "!border-volt/40 !bg-[color-mix(in_srgb,var(--volt)_7%,var(--surface))]"
                      : "")
                  }
                >
                  <div
                    role={i === 0 ? "group" : undefined}
                    aria-label={i === 0 ? "Live match score" : undefined}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em]">
                      <span className={m.live ? "text-volt" : "text-muted"}>
                        <span className="i18n-skip">{m.live ? "LIVE" : "FULL TIME"}</span>
                      </span>
                      <span className="text-muted i18n-skip">{m.live ? m.minute + "'" : "90'"}</span>
                    </div>

                    <div className="mt-6 flex items-center justify-between gap-4">
                      <div className="text-center">
                        <span className="display block text-4xl sm:text-5xl i18n-skip">{m.home}</span>
                        <span className="display mt-2 block text-5xl text-volt sm:text-6xl i18n-skip">
                          {m.scoreH}
                        </span>
                      </div>
                      <span className="font-mono text-[12px] text-muted" aria-hidden="true">
                        VS
                      </span>
                      <div className="text-center">
                        <span className="display block text-4xl sm:text-5xl i18n-skip">{m.away}</span>
                        <span className="display mt-2 block text-5xl text-volt sm:text-6xl i18n-skip">
                          {m.scoreA}
                        </span>
                      </div>
                    </div>
                    {i === 0 && (
                      <p className="sr-only i18n-skip">
                        {m.scoreH} - {m.scoreA}
                      </p>
                    )}

                    <p className="mt-6 border-t border-line-soft pt-4 text-[13px] text-muted">
                      {meta.venue}
                    </p>
                  </div>
                </TiltCard>
              </RevealItem>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}
