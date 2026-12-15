"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { Crown, Download, Flame } from "@/components/icons";
import { LayeredChartBar } from "@/components/icons/layered";
import { Avatar, SectionHeading, useCalm, type PersonKey } from "./shared";

const BOARD: { who: PersonKey; name: string; xp: number; ontime: number }[] = [
  { who: "ananya", name: "Ananya Rao", xp: 1284, ontime: 96 },
  { who: "dev", name: "Dev Kapoor", xp: 1190, ontime: 91 },
  { who: "meera", name: "Meera Shah", xp: 1042, ontime: 94 },
  { who: "sara", name: "Sara Joseph", xp: 918, ontime: 88 },
];

function Count({ p, to, range }: { p: MotionValue<number>; to: number; range: [number, number] }) {
  const v = useTransform(p, range, [0, to], { clamp: true });
  const text = useTransform(v, (n) => Math.round(n).toLocaleString("en-US"));
  return <motion.span>{text}</motion.span>;
}

function Row({ p, i, calm }: { p: MotionValue<number>; i: number; calm: boolean }) {
  const r = BOARD[i];
  const start = 0.12 + i * 0.05;
  const width = useTransform(p, [start, start + 0.3], ["0%", `${(r.xp / BOARD[0].xp) * 100}%`]);
  return (
    <li className="grid grid-cols-[1.6rem_auto_1fr_auto] items-center gap-3 py-3">
      <span className="tg-mono text-center" style={{ color: i === 0 ? "var(--l-copper)" : "var(--l-muted)" }}>
        {i === 0 ? <Crown className="mx-auto h-4 w-4" /> : i + 1}
      </span>
      <Avatar who={r.who} size={30} />
      <div className="min-w-0">
        <p className="truncate text-[0.92rem] font-semibold">{r.name}</p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--l-line)" }}>
          <motion.div
            className="h-full rounded-full"
            style={{
              width: calm ? `${(r.xp / BOARD[0].xp) * 100}%` : width,
              background: i === 0 ? "var(--l-copper)" : "var(--l-ink-2)",
              opacity: i === 0 ? 1 : 0.45,
            }}
          />
        </div>
      </div>
      <div className="text-right">
        <p className="tg-mono !text-[0.86rem] font-semibold">
          {calm ? r.xp.toLocaleString("en-US") : <Count p={p} to={r.xp} range={[start, start + 0.3]} />} XP
        </p>
        <p className="tg-mono !text-[0.66rem]" style={{ color: "var(--l-muted)" }}>
          {r.ontime}% on time
        </p>
      </div>
    </li>
  );
}

const STREAK_DAYS = 21;
const STREAK_LIT = 12;

function StreakCell({ p, i, calm }: { p: MotionValue<number>; i: number; calm: boolean }) {
  const lit = i < STREAK_LIT;
  const at = 0.2 + (i / STREAK_LIT) * 0.32;
  const o = useTransform(p, [at, at + 0.03], [0, 1]);
  return (
    <span className="relative aspect-square rounded-[0.35rem]" style={{ background: "var(--l-line)" }}>
      {lit ? (
        <motion.span
          className="absolute inset-0 rounded-[0.35rem]"
          style={{
            opacity: calm ? 1 : o,
            background: i === STREAK_LIT - 1 ? "var(--l-copper)" : "color-mix(in srgb, var(--l-copper) 62%, transparent)",
          }}
        />
      ) : null}
    </span>
  );
}

const SERIES = [12, 18, 15, 22, 28, 24, 31, 36, 33, 41, 46, 52];

function ReportChart({ p, calm }: { p: MotionValue<number>; calm: boolean }) {
  const w = 320;
  const h = 140;
  const max = 56;
  const pts = SERIES.map((v, i) => [(i / (SERIES.length - 1)) * w, h - (v / max) * h] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  const draw = useTransform(p, [0.18, 0.55], calm ? [1, 1] : [0, 1]);
  const fill = useTransform(p, [0.4, 0.6], [0, 1]);
  return (
    <svg viewBox={`0 0 ${w} ${h + 4}`} className="h-auto w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id="tg-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--l-copper)" stopOpacity="0.32" />
          <stop offset="100%" stopColor="var(--l-copper)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1="0" x2={w} y1={h * f} y2={h * f} stroke="var(--l-line)" strokeDasharray="3 5" />
      ))}
      <motion.path d={area} fill="url(#tg-area)" style={{ opacity: calm ? 1 : fill }} />
      <motion.path
        d={line}
        fill="none"
        stroke="var(--l-copper)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ pathLength: draw }}
      />
    </svg>
  );
}

export function Momentum() {
  const calm = useCalm();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start end", "end start"] });

  return (
    <section id="momentum" ref={ref} aria-labelledby="momentum-title" className="relative py-28 md:py-40">
      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <SectionHeading
          id="momentum-title"
          index="Leaderboard, streaks & reports"
          title={
            <>
              Good work should
              <br />
              <span className="tg-copper">leave a mark.</span>
            </>
          }
          lede="Completed tasks earn XP weighted by priority, with on-time bonuses and fair overdue accountability. Project-based streaks stay protected on Saturdays and company holidays, while reports give managers clear delivery visibility."
        />

        <div className="mt-16 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
          <div className="tg-surface rounded-[1.6rem] p-5 sm:p-7">
            <div className="flex items-center justify-between">
              <h3 className="text-[1.2rem] font-bold tracking-tight">Leaderboard</h3>
              <div className="tg-well flex shrink-0 whitespace-nowrap rounded-full p-1 text-[0.7rem] font-semibold sm:text-[0.74rem]">
                {["Week", "Month", "All time"].map((t, i) => (
                  <span
                    key={t}
                    className="rounded-full px-2.5 py-1"
                    style={i === 1 ? { background: "var(--l-surface)", color: "var(--l-copper)" } : { color: "var(--l-muted)" }}
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <ol className="mt-4 divide-y" style={{ borderColor: "var(--l-line)" }}>
              {BOARD.map((r, i) => (
                <Row key={r.who} p={p} i={i} calm={calm} />
              ))}
            </ol>

            <div className="mt-6 rounded-2xl p-4 tg-well">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-[0.95rem] font-bold">
                  <Flame className="h-5 w-5" style={{ color: "var(--l-copper)" }} />
                  <span>
                    {calm ? STREAK_LIT : <Count p={p} to={STREAK_LIT} range={[0.2, 0.52]} />}-day work streak
                  </span>
                </p>
                <span className="tg-mono !text-[0.7rem]" style={{ color: "var(--l-muted)" }}>
                  Holiday-safe · Best: 19d
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5" aria-hidden="true">
                {[
                  { label: "All 12d", active: true },
                  { label: "WEB 12d", active: false },
                  { label: "OPS 6d", active: false },
                ].map((chip) => (
                  <span
                    key={chip.label}
                    className="rounded-full px-2 py-0.5 text-[0.68rem] font-semibold"
                    style={
                      chip.active
                        ? { background: "var(--l-copper-soft)", color: "var(--l-copper-ink)" }
                        : { background: "var(--l-surface)", color: "var(--l-muted)" }
                    }
                  >
                    {chip.label}
                  </span>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-[repeat(21,minmax(0,1fr))] gap-1" aria-hidden="true">
                {Array.from({ length: STREAK_DAYS }).map((_, i) => (
                  <StreakCell key={i} p={p} i={i} calm={calm} />
                ))}
              </div>
            </div>
          </div>

          <div className="tg-surface flex flex-col rounded-[1.6rem] p-5 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <LayeredChartBar size={28} className="tg-ico h-7 w-7" />
                <h3 className="text-[1.2rem] font-bold tracking-tight">Delivery report</h3>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[0.76rem] font-semibold" style={{ borderColor: "var(--l-line-strong)" }}>
                <Download className="h-3.5 w-3.5" /> CSV / PDF
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {["Project: Website relaunch", "Last 90 days", "Priority: High"].map((c) => (
                <span key={c} className="rounded-full px-2.5 py-1 text-[0.72rem] font-semibold" style={{ background: "var(--l-copper-soft)", color: "var(--l-copper-ink)" }}>
                  {c}
                </span>
              ))}
            </div>
            <div className="mt-6 grid grid-cols-3 gap-3">
              {[
                { label: "Completed", to: 342 },
                { label: "On time", to: 92, suffix: "%" },
                { label: "Overdue", to: 7 },
              ].map((k) => (
                <div key={k.label}>
                  <p className="text-[clamp(1.6rem,3vw,2.3rem)] font-bold leading-none tracking-tight">
                    {calm ? k.to : <Count p={p} to={k.to} range={[0.15, 0.45]} />}
                    {k.suffix ?? ""}
                  </p>
                  <p className="mt-1.5 text-[0.8rem]" style={{ color: "var(--l-muted)" }}>
                    {k.label}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-auto pt-8">
              <ReportChart p={p} calm={calm} />
              <p className="tg-mono mt-2 flex justify-between !text-[0.64rem]" style={{ color: "var(--l-muted)" }}>
                <span>Sep</span>
                <span>Oct</span>
                <span>Nov</span>
                <span>Dec</span>
              </p>
            </div>
          </div>
        </div>
        <p className="mt-4 text-[0.8rem]" style={{ color: "var(--l-muted)" }}>
          Sample data for illustration.
        </p>
      </div>
    </section>
  );
}
