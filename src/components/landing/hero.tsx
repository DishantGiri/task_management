"use client";

import Link from "next/link";
import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { ArrowDown, ArrowRight } from "@/components/icons";
import { AppWindow } from "./app-window";
import { LOGIN_HREF, MARK_BOTTOM, MARK_TOP, useCalm } from "./shared";

function Mark({ progress }: { progress: MotionValue<number> }) {
  const tx = useTransform(progress, [0, 1], [-9, 0]);
  const ty = useTransform(progress, [0, 1], [-8, 0]);
  const tr = useTransform(progress, [0, 1], [-18, 0]);
  const bx = useTransform(progress, [0, 1], [9, 0]);
  const by = useTransform(progress, [0, 1], [8, 0]);
  const br = useTransform(progress, [0, 1], [18, 0]);
  const seam = useTransform(progress, [0.85, 1], [0, 1]);

  return (
    <svg viewBox="-6 -6 60 60" className="h-full w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id="tg-hero-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F2C49E" />
          <stop offset="100%" stopColor="#C46A30" />
        </linearGradient>
        <linearGradient id="tg-hero-bot" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#A9551F" />
          <stop offset="100%" stopColor="#6A2E0E" />
        </linearGradient>
        <radialGradient id="tg-hero-spark" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#FFE3C7" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#E29763" stopOpacity="0" />
        </radialGradient>
      </defs>
      <motion.circle cx="24" cy="24" r="10" fill="url(#tg-hero-spark)" style={{ opacity: seam, scale: seam }} />
      <motion.path
        d={MARK_TOP}
        fill="url(#tg-hero-top)"
        style={{ x: tx, y: ty, rotate: tr, transformBox: "fill-box", transformOrigin: "center" }}
      />
      <motion.path
        d={MARK_BOTTOM}
        fill="url(#tg-hero-bot)"
        style={{ x: bx, y: by, rotate: br, transformBox: "fill-box", transformOrigin: "center" }}
      />
    </svg>
  );
}

function HeroCopy({ lock }: { lock: MotionValue<number> }) {
  const third = useTransform(lock, [0.55, 1], [0.32, 1]);
  return (
    <div className="max-w-[40rem]">
      <h1 id="hero-title" className="tg-display text-[clamp(2.5rem,5.2vw,4.6rem)]">
        <span className="block">The plan.</span>
        <span className="block" style={{ color: "var(--l-ink-2)" }}>
          The chatter.
        </span>
        <motion.span className="block tg-copper" style={{ opacity: third }}>
          Interlocked.
        </motion.span>
      </h1>
      <p className="tg-lede mt-7">
        Taskquay keeps your company&apos;s projects, tasks, live video meetings and team
        conversations in one workspace, so every decision sits right next to the work.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link href={LOGIN_HREF} className="tg-btn tg-btn-primary">
          Sign in to Taskquay
          <ArrowRight className="h-4 w-4" />
        </Link>
        <a href="#views" className="tg-btn tg-btn-ghost">
          See it move
          <ArrowDown className="h-4 w-4" />
        </a>
      </div>
      <p className="mt-5 text-[0.86rem]" style={{ color: "var(--l-muted)" }}>
        Sign in with your company Google account. An admin approves new teammates.
      </p>
    </div>
  );
}

function CalmHero() {
  const locked = useMotionValue(1);
  return (
    <section aria-labelledby="hero-title" className="relative pt-28 md:pt-36">
      <div className="relative mx-auto grid max-w-[1240px] items-center gap-10 px-5 md:grid-cols-[1.25fr_1fr] md:px-8">
        <HeroCopy lock={locked} />
        <div className="mx-auto aspect-square w-48 md:w-full md:max-w-[18rem]">
          <Mark progress={locked} />
        </div>
      </div>
      <div className="relative mx-auto mt-16 aspect-[4/5] w-[min(1080px,92vw)] sm:aspect-[16/10]">
        <AppWindow progress={locked} />
      </div>
    </section>
  );
}

export function Hero() {
  const calm = useCalm();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });

  const lock = useTransform(p, [0, 0.26], [0, 1]);
  const copyY = useTransform(p, [0.3, 0.5], ["0vh", "-14vh"]);
  const copyOpacity = useTransform(p, [0.3, 0.46], [1, 0]);
  const markScale = useTransform(p, [0.28, 0.5], [1, 0.55]);
  const markOpacity = useTransform(p, [0.34, 0.5], [1, 0]);
  const glowX = useTransform(p, [0, 1], ["62%", "48%"]);
  const glowY = useTransform(p, [0, 1], ["38%", "70%"]);

  const winY = useTransform(p, [0.3, 0.74], ["82vh", "0vh"]);
  const winRotate = useTransform(p, [0.3, 0.74], [30, 0]);
  const winScale = useTransform(p, [0.3, 0.74], [0.84, 1]);
  const winOpacity = useTransform(p, [0.3, 0.42], [0, 1]);
  const capOpacity = useTransform(p, [0.58, 0.7], [0, 1]);
  const capY = useTransform(p, [0.58, 0.7], [16, 0]);
  const cardTravel = useTransform(p, [0.78, 0.95], [0, 1]);

  if (calm) return <CalmHero />;

  return (
    <section ref={ref} aria-labelledby="hero-title" className="relative h-[300vh]">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute h-[60vmax] w-[60vmax] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
          style={{
            left: glowX,
            top: glowY,
            background: "radial-gradient(circle, var(--l-copper-glow) 0%, transparent 65%)",
          }}
        />

        <div className="relative mx-auto grid h-full max-w-[1240px] content-center items-center gap-6 px-5 pt-16 md:grid-cols-[1.25fr_1fr] md:gap-10 md:px-8">
          <motion.div style={{ y: copyY, opacity: copyOpacity }} className="order-2 md:order-1">
            <HeroCopy lock={lock} />
          </motion.div>
          <motion.div
            className="order-1 mx-auto aspect-square w-28 sm:w-40 md:order-2 md:w-full md:max-w-[20rem]"
            style={{ scale: markScale, opacity: markOpacity }}
          >
            <Mark progress={lock} />
          </motion.div>
        </div>

        <motion.p
          className="pointer-events-none absolute inset-x-0 top-[calc(4rem+3svh)] px-5 text-center text-[clamp(1.2rem,2vw,1.7rem)] font-bold tracking-tight"
          style={{ opacity: capOpacity, y: capY }}
        >
          Every project, every view, <span className="tg-copper">one window.</span>
        </motion.p>

        <div
          className="pointer-events-none absolute inset-x-0 bottom-[3svh] top-[calc(4rem+11svh)] flex justify-center px-[4vw]"
          style={{ perspective: "1400px" }}
        >
          <motion.div
            className="h-full max-h-[680px] w-full max-w-[1080px]"
            style={{
              y: winY,
              rotateX: winRotate,
              scale: winScale,
              opacity: winOpacity,
              transformOrigin: "50% 0%",
            }}
          >
            <AppWindow progress={cardTravel} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
