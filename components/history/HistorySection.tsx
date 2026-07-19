"use client";

import { Reveal } from "@/components/ui/Reveal";
import { KineticHeading } from "@/components/ui/KineticHeading";
import { useStore } from "@/lib/store";

/* Full-width story band. The 3D camera drifts high above the pitch here,
   so the type sits over the empty stadium like a broadcast closing shot.

   When highlight videos are loaded from the YouTube API, we show the most
   relevant video thumbnail and link. Otherwise, falls back to the original
   static history paragraph. */
export function HistorySection() {
  const videos = useStore((s) => s.highlightVideos);
  const hasVideos = videos.length > 0;
  const featured = hasVideos ? videos[0] : null;

  return (
    <section id="history" aria-label="History in the making" className="relative">
      <div className="mx-auto max-w-[1800px] px-4 py-28 text-center sm:px-6 md:py-40">
        <KineticHeading
          lines={["One kick", "Changed a final"]}
          className="text-6xl sm:text-7xl lg:text-8xl"
        />
        <Reveal>
          <p className="mx-auto mt-8 max-w-[58ch] text-[15px] leading-relaxed text-muted">
            {featured
              ? featured.title
              : "In 1994, a World Cup final came down to a penalty shootout for the first time, and one skied kick handed the trophy to Brazil. Moments like that are why every second of crowd flow matters."}
          </p>
        </Reveal>

        {featured ? (
          <Reveal>
            <a
              href={featured.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group mx-auto mt-10 block max-w-[640px] overflow-hidden rounded-xl"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={featured.thumbnailUrl}
                alt={featured.title}
                className="w-full rounded-xl transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <p className="mt-3 text-[12px] uppercase tracking-widest text-muted/60">
                {featured.channelTitle} &middot;{" "}
                {new Date(featured.publishedAt).toLocaleDateString("en-US", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </a>
          </Reveal>
        ) : null}

        {hasVideos && videos.length > 1 ? (
          <Reveal>
            <div className="mx-auto mt-10 grid max-w-[900px] gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {videos.slice(1, 4).map((v) => (
                <a
                  key={v.id}
                  href={v.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block overflow-hidden rounded-lg text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={v.thumbnailUrl}
                    alt={v.title}
                    className="aspect-video w-full rounded-lg object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <p className="mt-2 line-clamp-2 text-[13px] leading-snug">{v.title}</p>
                </a>
              ))}
            </div>
          </Reveal>
        ) : null}

        <Reveal>
          <a className="btn btn-ghost mt-8" href="#news">
            More stories
          </a>
        </Reveal>
      </div>
    </section>
  );
}
