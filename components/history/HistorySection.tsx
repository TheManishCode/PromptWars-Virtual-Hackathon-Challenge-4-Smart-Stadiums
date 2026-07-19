"use client";

import { Reveal } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";

/* Full-width story band. The 3D camera drifts high above the pitch here,
   so the type sits over the empty stadium like a broadcast closing shot. */
export function HistorySection() {
  return (
    <section id="history" aria-label="History in the making" className="relative">
      <div className="mx-auto max-w-[1400px] px-4 py-28 text-center sm:px-6 md:py-40">
        <KineticHeading
          lines={["One kick", "Changed a final"]}
          className="text-6xl sm:text-7xl lg:text-8xl"
        />
        <Reveal>
          <p className="mx-auto mt-8 max-w-[58ch] text-[15px] leading-relaxed text-muted">
            In 1994, a World Cup final came down to a penalty shootout for the
            first time, and one skied kick handed the trophy to Brazil. Moments
            like that are why every second of crowd flow matters.
          </p>
        </Reveal>
        <Reveal>
          <a className="btn btn-ghost mt-8" href="#news">
            More stories
          </a>
        </Reveal>
      </div>
    </section>
  );
}
