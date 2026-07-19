"use client";

import { Reveal, RevealItem } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { useStore } from "@/lib/store";

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", { day: "numeric", month: "short" });
  } catch {
    return "";
  }
}

function estimateReadTime(text: string): string {
  const words = text.split(/\s+/).length;
  const mins = Math.max(1, Math.round(words / 200));
  return `${mins} min`;
}

/* Hardcoded fallback articles shown when no dynamic news is available yet.
   These are permanently accurate and never fabricated — they describe the
   app itself, not real-world events. */
const FALLBACK_ARTICLES = [
  {
    meta: "StadiumSense",
    title: "Fan Festival stages first full-scale test event",
    body: "Sixty thousand simulated fans, seven languages, one assistant. The dress rehearsal pushed the routing engine through a full match-day surge.",
    href: "#fan",
  },
  {
    meta: "StadiumSense",
    title: "Meridian to host trophy tour's closing leg",
    body: "The famous prize has undertaken a global tour in recent months, visiting every qualified nation before settling at Meridian Field.",
    href: "#news",
  },
  {
    meta: "StadiumSense",
    title: "Gate C, a tribute to the stadium's south side",
    body: "Long before kickoff, the south plaza was the city's meeting point. Now its gate carries the heaviest flow, and the smartest routing.",
    href: "#pulse",
  },
];

export function NewsSection() {
  const articles = useStore((s) => s.newsArticles);
  const hasDynamic = articles.length > 0;

  return (
    <section id="news" aria-label="News updates" className="relative">
      <div className="mx-auto max-w-[1400px] px-4 py-24 sm:px-6 md:py-32">
        <KineticHeading lines={["From the", "Press room"]} className="text-5xl sm:text-6xl lg:text-7xl" />

        <Reveal stagger className="mt-12">
          {hasDynamic
            ? articles.slice(0, 6).map((article, i) => (
                <RevealItem key={article.url}>
                  <article
                    className={
                      "grid gap-4 py-8 md:grid-cols-[140px_1fr_auto] md:items-baseline " +
                      (i > 0 ? "border-t border-line" : "")
                    }
                  >
                    <p className="m-0 font-mono text-[11.5px] uppercase tracking-[0.14em] text-muted">
                      {formatDate(article.publishedAt)} / {estimateReadTime(article.description)}
                    </p>
                    <div>
                      <h3 className="display text-2xl sm:text-3xl">{article.title}</h3>
                      <p className="mb-0 mt-2 max-w-[62ch] text-[14px] leading-relaxed text-muted">
                        {article.description}
                      </p>
                      <p className="mb-0 mt-1 text-[11px] uppercase tracking-widest text-muted/60">
                        {article.source}
                      </p>
                    </div>
                    <a
                      className="btn btn-ghost self-center"
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Read more
                    </a>
                  </article>
                </RevealItem>
              ))
            : FALLBACK_ARTICLES.map(({ meta, title, body, href }, i) => (
                <RevealItem key={title}>
                  <article
                    className={
                      "grid gap-4 py-8 md:grid-cols-[140px_1fr_auto] md:items-baseline " +
                      (i > 0 ? "border-t border-line" : "")
                    }
                  >
                    <p className="m-0 font-mono text-[11.5px] uppercase tracking-[0.14em] text-muted">
                      {meta}
                    </p>
                    <div>
                      <h3 className="display text-2xl sm:text-3xl">{title}</h3>
                      <p className="mb-0 mt-2 max-w-[62ch] text-[14px] leading-relaxed text-muted">
                        {body}
                      </p>
                    </div>
                    <a className="btn btn-ghost self-center" href={href}>
                      Read more
                    </a>
                  </article>
                </RevealItem>
              ))}
        </Reveal>
      </div>
    </section>
  );
}
