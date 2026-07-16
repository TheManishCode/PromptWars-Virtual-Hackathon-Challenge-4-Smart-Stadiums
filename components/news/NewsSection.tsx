"use client";

import { Reveal } from "@/components/ui/Reveal";

const ARTICLES = [
  {
    meta: "15 Jun · 5 Min",
    title: "Fan Festival™ stages first full-scale test event",
    body: "Sixty thousand simulated fans, seven languages, one assistant. The dress rehearsal pushed the routing engine through a full match-day surge.",
    href: "#fan",
    delay: undefined,
  },
  {
    meta: "13 Jun · 4 Min",
    title: "Meridian to host trophy tour's closing leg",
    body: "The famous prize has undertaken a global tour in recent months, visiting every qualified nation before settling at Meridian Field.",
    href: "#news",
    delay: 1 as const,
  },
  {
    meta: "11 Jun · 6 Min",
    title: "Gate C — a tribute to the stadium's south side",
    body: "Long before kickoff, the south plaza was the city's meeting point. Now its gate carries the heaviest flow — and the smartest routing.",
    href: "#pulse",
    delay: 2 as const,
  },
];

export function NewsSection() {
  return (
    <section className="inner news-wrap" id="news" aria-label="News updates">
      <div className="news-top">
        <Reveal as="h2" className="sec-head">
          News
          <br />
          <span className="tone">Updates</span>
        </Reveal>
        <Reveal as="p" className="blurb" delay={1}>
          The FIFA World Cup 2026 comes to Meridian Field — and for the first time, one AI reasoning layer runs the fan
          experience and the ops room together.
        </Reveal>
      </div>

      <div className="news-grid">
        {ARTICLES.map(({ meta, title, body, href, delay }) => (
          <Reveal as="article" key={title} className="news-card" delay={delay}>
            <p className="news-meta">{meta}</p>
            <h3>{title}</h3>
            <p>{body}</p>
            <a className="wine-btn" href={href}>
              Read More ▸
            </a>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
