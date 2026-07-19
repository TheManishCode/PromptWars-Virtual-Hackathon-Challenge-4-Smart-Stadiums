"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { useReducedMotion } from "@/hooks/useMediaFlags";

interface StandingRow {
  rank: number;
  flag: string;
  team: string;
  pld: number;
  pts: number;
  qualifies: boolean;
}

const GROUPS: { letter: string; rows: StandingRow[] }[] = [
  {
    letter: "A",
    rows: [
      { rank: 1, flag: "🇳🇱", team: "Netherlands", pld: 3, pts: 7, qualifies: true },
      { rank: 2, flag: "🇪🇨", team: "Ecuador", pld: 3, pts: 4, qualifies: true },
      { rank: 3, flag: "🇸🇳", team: "Senegal", pld: 3, pts: 3, qualifies: false },
      { rank: 4, flag: "🇶🇦", team: "Qatar", pld: 3, pts: 1, qualifies: false },
    ],
  },
  {
    letter: "B",
    rows: [
      { rank: 1, flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", team: "England", pld: 3, pts: 7, qualifies: true },
      { rank: 2, flag: "🇺🇸", team: "USA", pld: 3, pts: 5, qualifies: true },
      { rank: 3, flag: "🇮🇷", team: "IR Iran", pld: 3, pts: 3, qualifies: false },
      { rank: 4, flag: "🏳️", team: "Euro Play Off", pld: 3, pts: 0, qualifies: false },
    ],
  },
  {
    letter: "C",
    rows: [
      { rank: 1, flag: "🇦🇷", team: "Argentina", pld: 3, pts: 6, qualifies: true },
      { rank: 2, flag: "🇵🇱", team: "Poland", pld: 3, pts: 4, qualifies: true },
      { rank: 3, flag: "🇲🇽", team: "Mexico", pld: 3, pts: 4, qualifies: false },
      { rank: 4, flag: "🇸🇦", team: "Saudi Arabia", pld: 3, pts: 3, qualifies: false },
    ],
  },
  {
    letter: "D",
    rows: [
      { rank: 1, flag: "🇫🇷", team: "France", pld: 3, pts: 6, qualifies: true },
      { rank: 2, flag: "🇦🇺", team: "Australia", pld: 3, pts: 6, qualifies: true },
      { rank: 3, flag: "🇹🇳", team: "Tunisia", pld: 3, pts: 4, qualifies: false },
      { rank: 4, flag: "🇩🇰", team: "Denmark", pld: 3, pts: 1, qualifies: false },
    ],
  },
];

/* Group cards flip in real 3D (rotateY) from a display cover to the
   standings table on the back. */
export function GroupsSection() {
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const reduce = useReducedMotion();
  const toggle = (letter: string) => setFlipped((f) => ({ ...f, [letter]: !f[letter] }));

  return (
    <section id="groups" aria-label="Group and knockout" className="relative">
      <div className="mx-auto max-w-[1800px] px-4 py-24 sm:px-6 md:py-32">
        <KineticHeading lines={["Group stage,", "Settled live"]} className="text-5xl sm:text-6xl lg:text-7xl" />

        <Reveal stagger className="mt-12 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {GROUPS.map(({ letter, rows }) => {
            const isFlipped = !!flipped[letter];
            return (
              <RevealItem key={letter}>
                <div className="h-[320px] [perspective:1100px]">
                  <motion.div
                    className="relative h-full w-full [transform-style:preserve-3d]"
                    animate={{ rotateY: isFlipped ? 180 : 0 }}
                    transition={
                      reduce ? { duration: 0 } : { type: "spring", stiffness: 170, damping: 26 }
                    }
                  >
                    {/* cover */}
                    <button
                      type="button"
                      onClick={() => toggle(letter)}
                      aria-expanded={isFlipped}
                      aria-label={`Group ${letter} — show standings`}
                      className="blade console absolute inset-0 flex cursor-pointer flex-col justify-between p-6 text-left [backface-visibility:hidden]"
                    >
                      <span className="display-ghost display text-[7rem] leading-none">{letter}</span>
                      <span>
                        <span className="display block text-2xl">Group {letter}</span>
                        <span className="mt-1 block font-mono text-[11px] uppercase tracking-[0.14em] text-volt">
                          View standings
                        </span>
                      </span>
                    </button>

                    {/* standings */}
                    <div className="console absolute inset-0 flex flex-col p-4 [backface-visibility:hidden] [transform:rotateY(180deg)]">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col" aria-label="Rank">#</th>
                            <th scope="col">Team</th>
                            <th scope="col" className="num">Pld</th>
                            <th scope="col" className="num">Pts</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((r) => (
                            <tr key={r.team} className={r.qualifies ? "text-ink" : "text-muted"}>
                              <td className="num">{r.rank}</td>
                              <td>
                                <span aria-hidden="true" className="mr-1.5">{r.flag}</span>
                                {r.team}
                              </td>
                              <td className="num">{r.pld}</td>
                              <td className="num font-semibold">{r.pts}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="mb-0 mt-auto pt-3 text-[12px] text-muted">
                        Top 2 advance to the Round of 16
                      </p>
                      <button
                        type="button"
                        className="chip absolute right-3 top-3"
                        onClick={() => toggle(letter)}
                        aria-label={`Group ${letter} — back to cover`}
                      >
                        Close
                      </button>
                    </div>
                  </motion.div>
                </div>
              </RevealItem>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}
