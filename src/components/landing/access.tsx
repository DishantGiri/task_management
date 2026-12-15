"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowRight, Check } from "@/components/icons";
import {
  LayeredLayoutDashboard,
  LayeredShieldCheck,
  LayeredUserCheck,
} from "@/components/icons/layered";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Avatar, LOGIN_HREF, SectionHeading, useCalm } from "./shared";

const STEPS = [
  {
    icon: LayeredUserCheck,
    title: "Sign in with Google",
    body: "Use your company Google account. No new password to remember.",
    demo: (
      <span className="tg-chip inline-flex items-center gap-2.5 rounded-full px-4 py-2 text-[0.84rem] font-semibold">
        <span className="grid h-5 w-5 place-items-center rounded-full border text-[0.7rem] font-bold" style={{ borderColor: "var(--l-line-strong)" }}>
          G
        </span>
        Continue with Google
      </span>
    ),
  },
  {
    icon: LayeredShieldCheck,
    title: "An admin approves",
    body: "New accounts wait for approval, so only your people get into your workspace.",
    demo: (
      <span className="tg-chip inline-flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-1.5 text-[0.8rem]">
        <Avatar who="sara" size={26} />
        <span className="font-semibold">Sara wants in</span>
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.74rem] font-bold text-white" style={{ background: "#5E8B5A" }}>
          <Check className="h-3 w-3" /> Approve
        </span>
      </span>
    ),
  },
  {
    icon: LayeredLayoutDashboard,
    title: "Your workspace opens",
    body: "Projects, chat and your own corner are ready the moment you land.",
    demo: (
      <span className="tg-chip inline-flex items-center gap-2.5 rounded-full px-4 py-2 text-[0.84rem] font-semibold">
        <span className="h-2 w-2 rounded-full" style={{ background: "#5E8B5A" }} />
        Welcome, Sara
      </span>
    ),
  },
];

function Step({ p, i, calm }: { p: MotionValue<number>; i: number; calm: boolean }) {
  const s = STEPS[i];
  const at = 0.22 + i * 0.14;
  const on = useTransform(p, [at, at + 0.06], [0.35, 1]);
  const Icon = s.icon;
  return (
    <motion.li className="relative flex gap-5 lg:flex-col lg:gap-0" style={{ opacity: calm ? 1 : on }}>
      <span className="relative z-10 grid h-14 w-14 shrink-0 place-items-center rounded-2xl tg-surface">
        <Icon size={28} className="tg-ico h-7 w-7" />
      </span>
      <div className="lg:mt-6">
        <p className="tg-mono tg-copper">Step {i + 1}</p>
        <h3 className="mt-1 text-[1.15rem] font-bold tracking-tight">{s.title}</h3>
        <p className="mt-2 max-w-[20rem] text-[0.96rem] leading-relaxed" style={{ color: "var(--l-ink-2)" }}>
          {s.body}
        </p>
        <div className="mt-5" aria-hidden="true">
          {s.demo}
        </div>
      </div>
    </motion.li>
  );
}

export function Access() {
  const calm = useCalm();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const draw = useTransform(p, [0.2, 0.55], [0, 1]);

  return (
    <section id="access" ref={ref} aria-labelledby="access-title" className="relative py-28 md:py-40">
      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <SectionHeading
          id="access-title"
          index="Access"
          title={
            <>
              Open to your team.
              <br />
              <span style={{ color: "var(--l-muted)" }}>Closed to everyone else.</span>
            </>
          }
        />
        <div className="relative mt-16">
          {/* connector: vertical on mobile, horizontal on desktop */}
          <div className="absolute bottom-10 left-7 top-7 w-px lg:hidden" style={{ background: "var(--l-line)" }} aria-hidden="true">
            <motion.div className="h-full w-full origin-top" style={{ scaleY: calm ? 1 : draw, background: "var(--l-copper)" }} />
          </div>
          <div className="absolute left-7 right-[10%] top-7 hidden h-px lg:block" style={{ background: "var(--l-line)" }} aria-hidden="true">
            <motion.div className="h-full w-full origin-left" style={{ scaleX: calm ? 1 : draw, background: "var(--l-copper)" }} />
          </div>
          <ol className="relative grid gap-12 lg:grid-cols-3 lg:gap-8">
            {STEPS.map((s, i) => (
              <Step key={s.title} p={p} i={i} calm={calm} />
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function Finale() {
  const calm = useCalm();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const pos = useTransform(p, [0.15, 0.75], ["100% 0%", "0% 0%"]);
  const y = useTransform(p, [0, 1], ["18%", "0%"]);

  return (
    <section ref={ref} aria-labelledby="finale-title" className="relative overflow-hidden pt-28 md:pt-40">
      <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-8 px-5 md:flex-row md:items-end md:justify-between md:px-8">
        <h2 id="finale-title" className="tg-h2 max-w-[36rem]">
          Bring the plan and the people
          <span className="tg-copper"> into one room.</span>
        </h2>
        <Link href={LOGIN_HREF} className="tg-btn tg-btn-primary !h-14 !px-7 !text-[1.05rem]">
          Sign in to Taskquay
          <ArrowRight className="h-5 w-5" />
        </Link>
      </div>

      <motion.p
        aria-hidden="true"
        className="tg-wordmark mt-16 select-none pb-[0.14em] text-center md:mt-24"
        style={calm ? { backgroundPosition: "0% 0%" } : { backgroundPosition: pos, y }}
      >
        Taskquay
      </motion.p>

      <footer className="border-t" style={{ borderColor: "var(--l-line)" }}>
        <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-5 py-8 text-[0.86rem] sm:flex-row sm:items-center sm:justify-between md:px-8" style={{ color: "var(--l-muted)" }}>
          <BrandLogo size="sm" />
          <p>Projects, tasks, live video meetings, notes and team chat for your company.</p>
          <div className="flex items-center gap-5">
            <Link href={LOGIN_HREF} className="tg-link">
              Sign in
            </Link>
            <span>© {new Date().getFullYear()} Taskquay</span>
          </div>
        </div>
      </footer>
    </section>
  );
}
