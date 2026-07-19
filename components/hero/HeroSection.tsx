"use client";

import { useRef } from "react";
import Image from "next/image";
import { motion, useScroll, useTransform, useReducedMotion } from "motion/react";
import { EASE_OUT_EXPO, maskUp, staggerChildren } from "@/lib/motion";

/* Full-viewport opening shot. The 3D world behind this section holds the
   aerial pose; scrolling away dives the camera while the DOM content
   parallaxes out on its own scroll progress. */
export function HeroSection() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  const imgY = useTransform(scrollYProgress, [0, 1], [0, 140]);
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0]);

  return (
    <section
      ref={ref}
      id="hero"
      aria-label="Welcome"
      className="relative flex min-h-[100dvh] items-end overflow-hidden"
    >
      {/* Player cutout, anchored right, drifting on scroll. */}
      <motion.div
        aria-hidden="true"
        style={reduce ? undefined : { y: imgY }}
        className="pointer-events-none absolute bottom-0 right-[-4%] w-[74vw] max-w-[720px] sm:right-[2%] sm:w-[52vw] lg:w-[42vw]"
      >
        <Image
          src="/assets/hero/ronaldo.png"
          alt=""
          width={612}
          height={408}
          priority
          className="h-auto w-full object-contain opacity-90 [filter:drop-shadow(0_30px_60px_rgba(0,0,0,0.55))]"
        />
      </motion.div>

      <motion.div
        style={reduce ? undefined : { opacity: fade }}
        className="relative mx-auto w-full max-w-[1400px] px-4 pb-24 pt-24 sm:px-6"
      >
        <motion.h1
          className="display text-[15vw] leading-[0.88] sm:text-[13vw] lg:text-[10.5rem]"
          variants={staggerChildren(0.12)}
          initial={reduce ? false : "hidden"}
          animate="show"
        >
          <span className="block overflow-hidden">
            <motion.span className="block" variants={maskUp}>
              Meridian
            </motion.span>
          </span>
          <span className="block overflow-hidden">
            <motion.span className="block text-volt" variants={maskUp}>
              World Cup 26
            </motion.span>
          </span>
        </motion.h1>

        <motion.p
          initial={reduce ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.7, ease: EASE_OUT_EXPO }}
          className="mt-6 max-w-[46ch] text-[15.5px] leading-relaxed text-muted sm:text-[17px]"
        >
          One AI reasoning layer guides 60,000 fans in seven languages and hands
          ops the answer before the bottleneck forms.
        </motion.p>

        <motion.div
          initial={reduce ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.62, duration: 0.7, ease: EASE_OUT_EXPO }}
          className="mt-8 flex flex-wrap gap-3"
        >
          <a className="btn btn-volt" href="#tickets">
            Get tickets
          </a>
          <a className="btn btn-ghost" href="#fan">
            Open fan companion
          </a>
        </motion.div>
      </motion.div>
    </section>
  );
}
