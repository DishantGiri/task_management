"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { Bell, Check, MessageSquare, UserPlus, Clock } from "@/components/icons";
import {
  LayeredBell,
  LayeredListChecks,
  LayeredNotebookPen,
  LayeredStickyNote,
} from "@/components/icons/layered";
import { SectionHeading, useCalm } from "./shared";

const ITEMS = [
  {
    icon: LayeredListChecks,
    title: "Personal to-dos",
    body: "Your private task list with custom reminders, priorities and calendar view, kept apart from team boards.",
  },
  {
    icon: LayeredStickyNote,
    title: "Sticky notes",
    body: "Quick thoughts on a board of colour-coded notes you can drag, pin and shuffle around.",
  },
  {
    icon: LayeredNotebookPen,
    title: "Notes",
    body: "Rich documents with Notion-style /shortcuts, headings, tables, checklists and shared team notes.",
  },
  {
    icon: LayeredBell,
    title: "Real-time notifications",
    body: "Instant inbox and browser alerts for assignments, @mentions, Mayday tasks, meetings and buzzes.",
  },
];

function Layer({
  p,
  speed,
  rotate,
  className,
  children,
  calm,
}: {
  p: MotionValue<number>;
  speed: number;
  rotate: [number, number];
  className: string;
  children: React.ReactNode;
  calm: boolean;
}) {
  const y = useTransform(p, [0, 1], [speed, -speed]);
  const r = useTransform(p, [0, 1], rotate);
  return (
    <motion.div
      className={`absolute ${className}`}
      style={calm ? { rotate: (rotate[0] + rotate[1]) / 2 } : { y, rotate: r }}
    >
      {children}
    </motion.div>
  );
}

function TodoCard() {
  const rows = [
    ["Book cab for Thursday", true],
    ["Reply to Meera's notes", true],
    ["Draft appraisal points", false],
    ["Renew parking pass", false],
  ] as const;
  return (
    <div className="tg-surface w-[15.5rem] rounded-2xl p-4">
      <p className="text-[0.92rem] font-bold">Today</p>
      <p className="tg-mono mb-3 !text-[0.66rem]" style={{ color: "var(--l-muted)" }}>
        Only you can see this list
      </p>
      <ul className="flex flex-col gap-2.5">
        {rows.map(([t, done]) => (
          <li key={t} className="flex items-center gap-2.5 text-[0.84rem]">
            <span
              className="grid h-[1.05rem] w-[1.05rem] shrink-0 place-items-center rounded-md border"
              style={{
                borderColor: done ? "var(--l-copper)" : "var(--l-line-strong)",
                background: done ? "var(--l-copper)" : "transparent",
                color: "#fff",
              }}
            >
              {done ? <Check className="h-3 w-3" /> : null}
            </span>
            <span style={{ color: done ? "var(--l-muted)" : "var(--l-ink)", textDecoration: done ? "line-through" : undefined }}>
              {t}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NoteDoc() {
  return (
    <div className="tg-surface w-[17rem] rounded-2xl p-5">
      <p className="text-[1.05rem] font-bold tracking-tight">Offsite plan</p>
      <p className="tg-mono mb-3 !text-[0.66rem]" style={{ color: "var(--l-muted)" }}>
        Edited 4 min ago
      </p>
      <div className="tg-bar mb-1.5 w-full" />
      <div className="tg-bar mb-4 w-[80%]" />
      <div className="overflow-hidden rounded-lg border text-[0.72rem]" style={{ borderColor: "var(--l-line)" }}>
        {[
          ["Day", "Venue", "Lead"],
          ["Fri", "Lakeview", "Meera"],
          ["Sat", "Old Mill", "Rohan"],
        ].map((row, i) => (
          <div
            key={i}
            className="grid grid-cols-3 border-b last:border-b-0"
            style={{ borderColor: "var(--l-line)", background: i === 0 ? "var(--l-surface-2)" : undefined, fontWeight: i === 0 ? 700 : 500 }}
          >
            {row.map((c) => (
              <span key={c} className="truncate px-2 py-1.5">
                {c}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Notifications() {
  const rows = [
    { icon: UserPlus, text: "Dev assigned you “Launch email”", time: "2m" },
    { icon: MessageSquare, text: "Meera commented on Homepage copy", time: "18m" },
    { icon: Clock, text: "Billing page QA is due tomorrow", time: "1h" },
  ];
  return (
    <div className="tg-surface w-[17.5rem] rounded-2xl p-2">
      <div className="flex items-center justify-between px-2.5 py-2">
        <span className="flex items-center gap-2 text-[0.86rem] font-bold">
          <Bell className="h-4 w-4" style={{ color: "var(--l-copper)" }} /> Inbox
        </span>
        <span className="rounded-full px-2 py-0.5 text-[0.66rem] font-bold text-white" style={{ background: "#B55E27" }}>
          3 new
        </span>
      </div>
      {rows.map(({ icon: Icon, text, time }) => (
        <div key={text} className="flex items-start gap-2.5 rounded-xl px-2.5 py-2">
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ background: "var(--l-copper-soft)", color: "var(--l-copper)" }}>
            <Icon className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 text-[0.8rem] leading-snug">{text}</span>
          <span className="tg-mono !text-[0.64rem]" style={{ color: "var(--l-muted)" }}>
            {time}
          </span>
        </div>
      ))}
    </div>
  );
}

function Sticky({ text, rose = false }: { text: string; rose?: boolean }) {
  return (
    <div className={`tg-paper ${rose ? "tg-paper-rose" : ""} w-[11.5rem] rounded-sm p-4`}>
      <div className="mx-auto -mt-6 mb-3 h-4 w-14 rounded-sm opacity-60" style={{ background: "var(--l-line-strong)" }} />
      <p className="text-[0.98rem] font-semibold leading-snug">{text}</p>
    </div>
  );
}

export function Corner() {
  const calm = useCalm();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start end", "end start"] });

  return (
    <section id="corner" ref={ref} aria-labelledby="corner-title" className="relative py-28 md:py-40">
      <div className="mx-auto grid max-w-[1240px] gap-16 px-5 md:px-8 lg:grid-cols-2 lg:gap-10">
        <div>
          <SectionHeading
            id="corner-title"
            index="Your corner"
            title={
              <>
                A desk of your own,
                <br />
                <span style={{ color: "var(--l-muted)" }}>inside the team&apos;s.</span>
              </>
            }
            lede="Not everything belongs on the project board. Taskquay gives each person a private space for the reminders, scribbles and drafts that keep a day moving."
          />
          <ul className="mt-12 border-t" style={{ borderColor: "var(--l-line)" }}>
            {ITEMS.map(({ icon: Icon, title, body }, i) => (
              <motion.li
                key={title}
                className="group flex gap-5 border-b py-5"
                style={{ borderColor: "var(--l-line)" }}
                initial={calm ? false : { opacity: 0, x: -24 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-10% 0px" }}
                transition={{ duration: 0.6, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
              >
                <Icon size={30} className="tg-ico mt-0.5 h-[30px] w-[30px] shrink-0" />
                <div>
                  <h3 className="text-[1.15rem] font-bold tracking-tight">{title}</h3>
                  <p className="mt-1 text-[0.96rem] leading-relaxed" style={{ color: "var(--l-ink-2)" }}>
                    {body}
                  </p>
                </div>
              </motion.li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto h-[36rem] w-full max-w-[34rem] sm:h-[40rem]" aria-hidden="true">
          <Layer p={p} calm={calm} speed={24} rotate={[-2, 1]} className="left-0 top-[2%]">
            <NoteDoc />
          </Layer>
          <Layer p={p} calm={calm} speed={64} rotate={[7, 3]} className="right-[2%] top-0 z-10">
            <Sticky text="Call Meera about the offsite venue" />
          </Layer>
          <Layer p={p} calm={calm} speed={44} rotate={[2, -2]} className="right-0 top-[36%] z-20">
            <TodoCard />
          </Layer>
          <Layer p={p} calm={calm} speed={16} rotate={[0, 0]} className="bottom-[8%] left-0 z-[5]">
            <Notifications />
          </Layer>
          <Layer p={p} calm={calm} speed={80} rotate={[-8, -3]} className="bottom-0 right-[6%] z-30">
            <Sticky text="Ship it Friday. Celebrate Monday." rose />
          </Layer>
        </div>
      </div>
    </section>
  );
}
