"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import {
  AtSign,
  Flame,
  MessageSquare,
  Pin,
  SendHorizontal,
  Video,
} from "@/components/icons";
import {
  LayeredCalendarClock,
  LayeredFileSpreadsheet,
  LayeredFileText,
  LayeredMessagesSquare,
} from "@/components/icons/layered";
import { Avatar, PEOPLE, useCalm, type PersonKey } from "./shared";

function Panel({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <article className="flex w-[min(84vw,25rem)] shrink-0 flex-col">
      <div className="tg-surface relative flex h-[min(46svh,24rem)] flex-col justify-center overflow-hidden rounded-[1.6rem] p-5">
        {children}
      </div>
      <h3 className="mt-6 text-[1.2rem] font-bold tracking-tight">{title}</h3>
      <p className="mt-2 max-w-[22rem] text-[0.96rem] leading-relaxed" style={{ color: "var(--l-ink-2)" }}>
        {body}
      </p>
    </article>
  );
}

function Bubble({
  who,
  children,
  mine = false,
}: {
  who: PersonKey;
  children: React.ReactNode;
  mine?: boolean;
}) {
  return (
    <div className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
      <Avatar who={who} size={26} />
      <div
        className="max-w-[80%] rounded-2xl px-3.5 py-2.5 text-[0.86rem] leading-snug"
        style={
          mine
            ? { background: "#B55E27", color: "#fff", borderBottomRightRadius: 6 }
            : { background: "var(--l-surface-2)", border: "1px solid var(--l-line)", borderBottomLeftRadius: 6 }
        }
      >
        {children}
      </div>
    </div>
  );
}

function DirectPanel() {
  const rows: { who: PersonKey; text: string; unread?: number; time: string }[] = [
    { who: "ananya", text: "Pushed the release notes draft", unread: 2, time: "10:42" },
    { who: "dev", text: "Rate limits are fixed on staging", time: "10:15" },
    { who: "meera", text: "Can we sync after lunch?", time: "09:58" },
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="tg-chip mb-1 flex items-center gap-3 p-2.5">
        <div className="flex -space-x-2">
          <Avatar who="sara" size={26} ring />
          <Avatar who="rohan" size={26} ring />
          <Avatar who="dev" size={26} ring />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.86rem] font-bold">Website relaunch</p>
          <p className="truncate text-[0.78rem]" style={{ color: "var(--l-muted)" }}>
            Sara: staging looks good to me
          </p>
        </div>
        <span className="grid h-5 min-w-[1.25rem] place-items-center rounded-full px-1.5 text-[0.66rem] font-bold text-white" style={{ background: "#B55E27" }}>
          5
        </span>
      </div>
      {rows.map((r) => (
        <div key={r.who} className="flex items-center gap-3 rounded-xl px-2.5 py-2">
          <Avatar who={r.who} size={28} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.86rem] font-semibold">{PEOPLE[r.who].name}</p>
            <p className="truncate text-[0.78rem]" style={{ color: "var(--l-muted)" }}>
              {r.text}
            </p>
          </div>
          <span className="tg-mono !text-[0.66rem]" style={{ color: "var(--l-muted)" }}>
            {r.time}
          </span>
        </div>
      ))}
    </div>
  );
}

function MentionPanel() {
  return (
    <div className="flex flex-col gap-4">
      <Bubble who="ananya">
        <span className="rounded px-1 font-semibold" style={{ background: "var(--l-copper-soft)", color: "var(--l-copper-ink)" }}>
          @Dev Kapoor
        </span>{" "}
        can you check the rate limits before Friday&apos;s demo?
      </Bubble>
      <Bubble who="dev" mine>
        On it. Linking the task here.
      </Bubble>
      <div className="tg-chip flex items-center gap-3 p-3">
        <span className="grid h-8 w-8 place-items-center rounded-full" style={{ background: "var(--l-copper-soft)", color: "var(--l-copper)" }}>
          <AtSign className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[0.82rem] font-semibold">Ananya mentioned you</p>
          <p className="truncate text-[0.76rem]" style={{ color: "var(--l-muted)" }}>
            in Website relaunch · just now
          </p>
        </div>
      </div>
    </div>
  );
}

function FilesPanel() {
  return (
    <div className="flex flex-col gap-3">
      <div className="tg-chip overflow-hidden">
        <div className="tg-well m-2.5 rounded-xl p-4">
          <div className="mx-auto w-[78%] rounded-md p-3" style={{ background: "var(--l-surface)", boxShadow: "0 6px 18px -10px rgba(0,0,0,.4)" }}>
            <div className="tg-bar mb-2 w-1/2" style={{ background: "var(--l-copper)" }} />
            <div className="tg-bar mb-1.5 w-full" />
            <div className="tg-bar mb-1.5 w-[92%]" />
            <div className="tg-bar mb-3 w-[70%]" />
            <div className="flex h-12 items-end gap-1.5">
              {[40, 65, 52, 85, 70].map((h, i) => (
                <span key={i} className="flex-1 rounded-sm" style={{ height: `${h}%`, background: i === 3 ? "var(--l-copper)" : "var(--l-line-strong)" }} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 px-3 pb-3">
          <LayeredFileText size={26} className="tg-ico h-[26px] w-[26px]" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.84rem] font-semibold">Q4-delivery-report.pdf</p>
            <p className="tg-mono !text-[0.66rem]" style={{ color: "var(--l-muted)" }}>
              PDF · 2.4 MB · opens in place
            </p>
          </div>
        </div>
      </div>
      <div className="tg-chip flex items-center gap-3 p-3">
        <LayeredFileSpreadsheet size={26} className="tg-ico h-[26px] w-[26px]" />
        <p className="min-w-0 flex-1 truncate text-[0.84rem] font-semibold">headcount-plan.xlsx</p>
        <span className="tg-mono !text-[0.66rem]" style={{ color: "var(--l-muted)" }}>
          48 KB
        </span>
      </div>
    </div>
  );
}

function PinPanel() {
  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.82rem]"
        style={{ background: "var(--l-copper-soft)", color: "var(--l-copper-ink)" }}
      >
        <Pin className="h-4 w-4 shrink-0" />
        <span className="truncate">
          <b>Pinned:</b> Release checklist lives in the Sprint 14 board
        </span>
      </div>
      <Bubble who="sara">Staging passed QA. Shipping at 5?</Bubble>
      <div className="flex flex-wrap gap-1.5 pl-9">
        {[
          ["👍", 4, true],
          ["🎉", 2, false],
          ["👀", 1, false],
        ].map(([e, n, mine]) => (
          <span
            key={String(e)}
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.8rem]"
            style={{
              borderColor: mine ? "var(--l-copper)" : "var(--l-line)",
              background: mine ? "var(--l-copper-soft)" : "var(--l-surface)",
            }}
          >
            <span aria-hidden="true">{e}</span>
            <span className="tg-mono !text-[0.7rem]">{n}</span>
          </span>
        ))}
      </div>
      <div className="tg-well flex items-center gap-2 rounded-full px-4 py-2.5 text-[0.82rem]" style={{ color: "var(--l-muted)" }}>
        <span className="flex-1">Reply to the thread</span>
        <SendHorizontal className="h-4 w-4" style={{ color: "var(--l-copper)" }} />
      </div>
    </div>
  );
}

function MeetingPanel() {
  return (
    <div className="tg-chip p-4">
      <div className="flex gap-4">
        <div className="w-16 shrink-0 overflow-hidden rounded-xl border text-center" style={{ borderColor: "var(--l-line)" }}>
          <div className="py-1 text-[0.66rem] font-bold uppercase tracking-wider text-white" style={{ background: "#B55E27" }}>
            Dec
          </div>
          <div className="py-1 text-[1.6rem] font-bold leading-none">12</div>
          <div className="pb-1.5 text-[0.66rem] font-semibold uppercase" style={{ color: "var(--l-muted)" }}>
            Thu
          </div>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[0.98rem] font-bold">
            <LayeredCalendarClock size={20} className="tg-ico h-5 w-5" />
            Sprint review
          </p>
          <p className="tg-mono mt-1 !text-[0.72rem]" style={{ color: "var(--l-muted)" }}>
            4:30 PM to 5:00 PM
          </p>
          <div className="mt-3 flex -space-x-1.5">
            {(["ananya", "dev", "meera", "rohan", "sara"] as PersonKey[]).map((p) => (
              <Avatar key={p} who={p} size={24} ring />
            ))}
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-[0.8rem]" style={{ background: "var(--l-surface-2)" }}>
        <Video className="h-4 w-4 shrink-0" style={{ color: "var(--l-copper)" }} />
        HD video room, breakout rooms, polls &amp; summaries
      </div>
    </div>
  );
}

function SocialPanel() {
  return (
    <div className="tg-chip flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2.5">
        <Avatar who="rohan" size={30} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.86rem] font-bold">Rohan Verma</p>
          <p className="tg-mono !text-[0.66rem]" style={{ color: "var(--l-muted)" }}>
            Engineering · 12m ago
          </p>
        </div>
      </div>
      <p className="text-[0.86rem] leading-snug">
        Shipped the v2.4 release with zero downtime! Huge shoutout to QA for catching the edge cases early.
      </p>
      <div className="flex items-center gap-3 pt-1 text-[0.76rem]" style={{ color: "var(--l-muted)" }}>
        <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--l-copper)" }}>
          <Flame className="h-3.5 w-3.5" /> 14
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageSquare className="h-3.5 w-3.5" /> 6 replies
        </span>
      </div>
    </div>
  );
}

function PokePanel() {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative grid h-24 w-24 place-items-center">
        <span className="tg-ring absolute inset-0 rounded-full border-2" style={{ borderColor: "var(--l-copper)" }} />
        <span className="grid h-20 w-20 place-items-center rounded-full" style={{ background: "var(--l-copper-soft)" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/buzz-comic.svg"
            alt="Buzz"
            className="tg-poke h-12 w-12 object-contain"
          />
        </span>
      </div>
      <p className="mt-5 text-[1.05rem] font-bold">Lycoris buzzed you</p>
      <p className="mt-1 text-[0.86rem]" style={{ color: "var(--l-muted)" }}>
        &ldquo;Client is on the call, need the deck&rdquo;
      </p>
      <span className="tg-btn tg-btn-primary mt-5 !h-9 !px-4 !text-[0.84rem]">Open chat</span>
    </div>
  );
}

const PANELS = [
  {
    title: "Direct messages and groups",
    body: "One-to-one threads and team groups, with unread counts that follow you across the app.",
    node: <DirectPanel />,
  },
  {
    title: "@mentions that land",
    body: "Mention a teammate and it reaches their notifications, not just a busy channel.",
    node: <MentionPanel />,
  },
  {
    title: "Files open in place",
    body: "Drag-and-drop PDFs, compressed images and spreadsheets up to 100 MB with instant inline previews.",
    node: <FilesPanel />,
  },
  {
    title: "Pins and reactions",
    body: "Pin the message everyone keeps asking for. React instead of replying “ok”.",
    node: <PinPanel />,
  },
  {
    title: "Live video meetings",
    body: "Launch instant HD video calls or scheduled meetings with screen share, breakout rooms, polls, Q&A and summaries.",
    node: <MeetingPanel />,
  },
  {
    title: "Company social feed",
    body: "Share team wins, announcements and updates with threaded replies, reactions and chat sharing.",
    node: <SocialPanel />,
  },
  {
    title: "Buzz, for the urgent bit",
    body: "A gentle nudge with a sound, for when a message alone is not getting noticed.",
    node: <PokePanel />,
  },
];

function Intro() {
  return (
    <div className="flex w-[min(84vw,27rem)] shrink-0 flex-col justify-center pr-4">
      <span className="mb-6 grid h-14 w-14 place-items-center rounded-2xl tg-surface">
        <LayeredMessagesSquare size={30} className="tg-ico h-[30px] w-[30px]" />
      </span>
      <p className="tg-mono tg-copper mb-4">Chat, meetings &amp; feed</p>
      <h2 id="chat-title" className="tg-h2">
        Talk where
        <br />
        the work is.
      </h2>
      <p className="tg-lede mt-5">
        Team chat, live video meetings and the company feed live inside Taskquay, a click away
        from every task — in full screen or the floating bubble.
      </p>
    </div>
  );
}

export function ChatStrip() {
  const calm = useCalm();
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [distance, setDistance] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || calm) return;
    const measure = () => setDistance(Math.max(0, track.scrollWidth - window.innerWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [calm]);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, [0.04, 0.96], [0, -distance]);
  const bar = useTransform(scrollYProgress, [0.04, 0.96], [0, 1]);

  const items = (
    <>
      <Intro />
      {PANELS.map((p) => (
        <Panel key={p.title} title={p.title} body={p.body}>
          {p.node}
        </Panel>
      ))}
    </>
  );

  if (calm) {
    return (
      <section id="chat" aria-labelledby="chat-title" className="relative py-24">
        <div className="tg-snap-row flex gap-8 overflow-x-auto px-5 pb-6 md:px-[max(2rem,calc((100vw-1240px)/2+2rem))]">
          {items}
        </div>
      </section>
    );
  }

  return (
    <section
      id="chat"
      ref={sectionRef}
      aria-labelledby="chat-title"
      className="relative"
      style={{ height: `calc(100svh + ${distance}px)` }}
    >
      <div className="sticky top-0 flex h-[100svh] flex-col justify-center overflow-hidden pt-16">
        <motion.div
          ref={trackRef}
          className="flex w-max items-start gap-8 px-5 md:gap-12 md:px-[max(2rem,calc((100vw-1240px)/2+2rem))]"
          style={{ x }}
        >
          {items}
        </motion.div>
        <div className="mx-auto mt-8 h-px w-[min(1240px,90vw)]" style={{ background: "var(--l-line)" }} aria-hidden="true">
          <motion.div className="h-full origin-left" style={{ scaleX: bar, background: "var(--l-copper)" }} />
        </div>
      </div>
    </section>
  );
}
