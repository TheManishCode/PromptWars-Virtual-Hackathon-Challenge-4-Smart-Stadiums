"use client";

import { Reveal } from "@/components/ui/Reveal";
import { Tilt } from "@/components/ui/Tilt";
import { HistorySceneSvg } from "@/components/svg/decorative";

export function HistorySection() {
  return (
    <section className="inner history-wrap" aria-label="History in the making">
      <Reveal className="history-stage">
        <div className="history-wine" aria-hidden="true" />
        <p className="history-rail" aria-hidden="true">
          History in the making
        </p>

        <div className="history-scene" aria-hidden="true">
          <HistorySceneSvg />
        </div>

        <Tilt className="history-card" reveal={false}>
          <h3>The missed penalty that changed a final</h3>
          <p>
            In 1994, a World Cup final came down to a penalty shootout for the first time — and one skied kick handed
            the trophy to Brazil. Moments like that are why every second of crowd flow matters.
          </p>
          <a className="wine-btn" href="#news">
            Read More ▸
          </a>
        </Tilt>

        <div className="history-dots" aria-hidden="true">
          <i></i>
          <i className="on"></i>
          <i></i>
          <i></i>
          <i></i>
        </div>
      </Reveal>
    </section>
  );
}
