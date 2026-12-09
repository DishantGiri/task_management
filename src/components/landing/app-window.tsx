"use client";

import { useLayoutEffect, useRef, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
} from "framer-motion";
import type { Priority } from "@prisma/client";
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Eye,
  GanttChartSquare,
  GripVertical,
  Kanban,
  List,
  ListTodo,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Trophy,
} from "@/components/icons";
import {
  LayeredBell,
  LayeredBookmarkCheck,
  LayeredChartBar,
  LayeredFolder,
  LayeredLayoutDashboard,
  LayeredListChecks,
  LayeredMessagesSquare,
  LayeredNotebookPen,
  LayeredSettings,
  LayeredStickyNote,
  LayeredUsers,
} from "@/components/icons/layered";
import { BrandLogo } from "@/components/shared/brand-logo";
import { PriorityBadge } from "@/components/shared/badges";
import { cn } from "@/lib/utils";
import { Avatar, type PersonKey } from "./shared";

/* ------------------------------------------------------------------ */
/* Sidebar: mirrors NAV_SECTIONS in components/layout/app-shell.tsx    */
/* ------------------------------------------------------------------ */

type NavItem = {
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  color: string;
  active?: boolean;
  badge?: number;
};

const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Workspace",
    items: [
      { label: "Overview", icon: LayeredLayoutDashboard, color: "text-[#3B7DD8] dark:text-[#5B9BF0]" },
      { label: "Projects", icon: LayeredFolder, color: "text-[#B55E27] dark:text-[#E0925C]", active: true },
      { label: "Tasks", icon: LayeredListChecks, color: "text-[#229A63] dark:text-[#34B87A]" },
      { label: "Notifications", icon: LayeredBell, color: "text-[#2D86A8] dark:text-[#4BA8CC]", badge: 6 },
      { label: "Chat", icon: LayeredMessagesSquare, color: "text-[#B55E27] dark:text-[#E29763]", badge: 3 },
    ],
  },
  {
    title: "Personal",
    items: [
      { label: "My To-Dos", icon: LayeredBookmarkCheck, color: "text-[#C27D1A] dark:text-[#E3A03E]" },
      { label: "Sticky Notes", icon: LayeredStickyNote, color: "text-[#C86E2E] dark:text-[#E59254]" },
      { label: "Notes", icon: LayeredNotebookPen, color: "text-[#2A8C82] dark:text-[#44B3A8]" },
    ],
  },
  {
    title: "Organization",
    items: [
      { label: "Team", icon: LayeredUsers, color: "text-[#4673B8] dark:text-[#6694D8]" },
      { label: "Leaderboard", icon: Trophy, color: "text-[#C27D1A] dark:text-[#E5A93B]" },
      { label: "Reports", icon: LayeredChartBar, color: "text-[#2D8F6F] dark:text-[#45B58E]" },
      { label: "Settings", icon: LayeredSettings, color: "text-[#586A84] dark:text-[#7E92B0]" },
    ],
  },
];

function Sidebar() {
  return (
    <aside className="hidden w-[232px] shrink-0 flex-col border-r border-[#D5DCE6] bg-white dark:border-white/[0.07] dark:bg-[#0D0E11] md:flex">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <BrandLogo size="sm" />
        <ChevronLeft className="h-4 w-4 text-[#9CA3AF]" />
      </div>
      <div className="px-3 py-2">
        <div className="dm-well flex h-8 items-center gap-2 rounded-full border border-[#E2E6EE] bg-white px-3 text-xs text-[#9CA3AF]">
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1">Search</span>
          <span className="font-mono text-[10px]">⌘K</span>
        </div>
      </div>
      <nav className="flex-1 space-y-3 overflow-hidden px-2.5 py-2" aria-hidden="true">
        {NAV.map((section) => (
          <div key={section.title} className="space-y-0.5">
            <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
              {section.title}
            </div>
            {section.items.map(({ label, icon: Icon, color, active, badge }) => (
              <div
                key={label}
                className={cn(
                  "flex items-center gap-2.5 rounded-full border px-3.5 py-[7px] text-[13px] font-medium",
                  active
                    ? "border-[#B55E27]/25 bg-[#F9EBDE] text-[#8F4416] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_1px_2px_rgba(181,94,39,0.08)] dark:border-[#E29763]/28 dark:bg-[#E29763]/[0.13] dark:text-[#F0B489] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    : "border-transparent text-[#4B5262] dark:text-[#989EAA]"
                )}
              >
                <Icon
                  size={20}
                  className={cn("h-5 w-5 shrink-0", active ? "text-[#B55E27] dark:text-[#EEAB7A]" : cn(color, "opacity-90"))}
                />
                <span className="flex-1 truncate">{label}</span>
                {badge ? (
                  <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-[#B55E27] px-1.5 text-[10px] font-semibold tabular-nums text-white dark:border dark:border-[#E29763]/35 dark:bg-[#E29763]/20 dark:text-[#F0B489]">
                    {badge}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-auto border-t border-[#EAECF0] px-3 py-3 dark:border-white/[0.07]">
        <div className="mb-2.5 flex items-center gap-2 px-1 text-[11px] text-[#737987]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#B55E27] dark:bg-[#E29763]" />
          Tue, Dec 8
          <span className="font-mono font-semibold text-[#20232B]">10:42 AM</span>
        </div>
        <div className="flex items-center gap-2.5 px-1">
          <Avatar who="ananya" size={30} />
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-semibold text-[#20232B]">Ananya Rao</p>
            <p className="truncate text-[11px] text-[#737987]">Product Manager</p>
          </div>
        </div>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* Board: mirrors components/tasks/kanban-board.tsx                    */
/* ------------------------------------------------------------------ */

type Stage = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";

type Card = {
  key: string;
  title: string;
  priority: Priority;
  due: string;
  who: PersonKey[];
  comments?: number;
  files?: number;
};

const STAGES: {
  id: Stage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  iconBg: string;
  rail: string;
  stageClass: string;
}[] = [
  { id: "TODO", label: "To Do", icon: ListTodo, iconColor: "text-slate-500 dark:text-slate-300", iconBg: "bg-slate-500/10 dark:bg-slate-400/12", rail: "bg-slate-400/70", stageClass: "dm-stage-todo" },
  { id: "IN_PROGRESS", label: "In Progress", icon: Clock, iconColor: "text-blue-600 dark:text-blue-400", iconBg: "bg-blue-500/10 dark:bg-blue-400/14", rail: "bg-blue-500/75", stageClass: "dm-stage-in-progress" },
  { id: "IN_REVIEW", label: "In Review / QA", icon: Eye, iconColor: "text-amber-600 dark:text-amber-400", iconBg: "bg-amber-500/10 dark:bg-amber-400/14", rail: "bg-amber-500/75", stageClass: "dm-stage-in-review" },
  { id: "DONE", label: "Done", icon: CheckCircle2, iconColor: "text-emerald-600 dark:text-emerald-400", iconBg: "bg-emerald-500/10 dark:bg-emerald-400/14", rail: "bg-emerald-500/75", stageClass: "dm-stage-done" },
];

const CARDS: Record<Stage, Card[]> = {
  TODO: [
    { key: "WEB-148", title: "Write onboarding checklist", priority: "MEDIUM", due: "Dec 14", who: ["meera"], comments: 2 },
    { key: "WEB-151", title: "Vendor contract review", priority: "LOW", due: "Dec 16", who: ["rohan"] },
  ],
  IN_PROGRESS: [
    { key: "WEB-139", title: "Client demo deck", priority: "HIGH", due: "Dec 11", who: ["dev", "sara"], comments: 4, files: 1 },
    { key: "WEB-142", title: "Pricing page copy", priority: "MEDIUM", due: "Dec 12", who: ["sara"], comments: 1 },
  ],
  IN_REVIEW: [
    { key: "WEB-133", title: "Accessibility audit", priority: "HIGH", due: "Dec 10", who: ["meera", "dev"], files: 2 },
  ],
  DONE: [
    { key: "WEB-130", title: "Fix invoice export", priority: "URGENT", due: "Dec 6", who: ["dev"], comments: 3 },
    { key: "WEB-127", title: "Office move survey", priority: "LOW", due: "Dec 5", who: ["meera"] },
  ],
};

const MOVING: Card = { key: "WEB-136", title: "Release notes v2.4", priority: "HIGH", due: "Today", who: ["ananya", "rohan"], comments: 5, files: 1 };

const CARD_H = 132;
const GAP = 12;
const SLOT = CARD_H + GAP;

function TaskCard({ card, stage, lifted = false }: { card: Card; stage: Stage; lifted?: boolean }) {
  const s = STAGES.find((x) => x.id === stage)!;
  return (
    <div
      className={cn(
        s.stageClass,
        "relative flex flex-col overflow-hidden rounded-[22px] border p-4 shadow-subtle",
        lifted && "shadow-[0_30px_65px_-14px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.14)]"
      )}
      style={{ height: CARD_H }}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <GripVertical className="-ml-1 h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#B55E27] dark:bg-[#E29763]" />
          <span className="truncate font-mono text-[11px] font-medium text-[#737987]">{card.key}</span>
        </div>
        <PriorityBadge priority={card.priority} showLabel={false} />
      </div>
      <p className="truncate text-[13px] font-medium leading-snug text-[#20232B]">{card.title}</p>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#F1F3F7] pt-2.5 dark:border-white/[0.06]">
        <div className="flex min-w-0 items-center gap-2.5 text-[11px] text-[#737987]">
          <span className={cn("inline-flex items-center gap-1 whitespace-nowrap font-medium", card.due === "Today" && "text-[#B55E27] dark:text-[#E29763]")}>
            <Calendar className="h-3 w-3" />
            {card.due}
          </span>
          {card.comments ? (
            <span className="hidden items-center gap-0.5 xl:inline-flex">
              <MessageSquare className="h-3 w-3" />
              {card.comments}
            </span>
          ) : null}
          {card.files ? (
            <span className="hidden items-center gap-0.5 2xl:inline-flex">
              <Paperclip className="h-3 w-3" />
              {card.files}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center -space-x-1.5">
          {card.who.map((w) => (
            <Avatar key={w} who={w} size={22} ring />
          ))}
        </div>
      </div>
    </div>
  );
}

function StageHeader({ stage, count, share }: { stage: (typeof STAGES)[number]; count: number; share: number }) {
  const Icon = stage.icon;
  return (
    <>
      <div className={cn(stage.stageClass, "flex items-center justify-between gap-2 rounded-full border px-2.5 py-2 shadow-subtle")}>
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", stage.iconBg)}>
            <Icon className={cn("h-3.5 w-3.5", stage.iconColor)} />
          </span>
          <h3 className="truncate text-[13px] font-semibold text-[#20232B]">{stage.label}</h3>
          <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#737987] dark:bg-white/[0.06]">
            {count}
          </span>
        </div>
        <Plus className="hidden h-3.5 w-3.5 shrink-0 text-[#737987] lg:block" />
      </div>
      <div className="mx-4 mb-3 mt-2.5 h-[2px] overflow-hidden rounded-full bg-[#EAECF0]/80 dark:bg-white/[0.06]">
        <div className={cn("h-full rounded-full transition-[width] duration-500", stage.rail)} style={{ width: `${share}%` }} />
      </div>
    </>
  );
}

const VIEW_TABS = [
  { label: "Board", icon: Kanban },
  { label: "List", icon: List },
  { label: "Calendar", icon: Calendar },
  { label: "Timeline", icon: GanttChartSquare },
];

/**
 * A miniature of the real Taskquay project board, built from the app's own classes.
 * `progress` (0..1) scrubs WEB-136 from "In Review / QA" to "Done".
 */
export function AppWindow({ progress }: { progress: MotionValue<number> }) {
  const x = useTransform(progress, [0, 1], ["0%", "100%"]);
  const lift = useTransform(progress, [0, 0.5, 1], [1, 1.04, 1]);
  const tilt = useTransform(progress, [0, 0.5, 1], [0, -2.5, 0]);
  const gap = useTransform(progress, [0.55, 1], [0, SLOT]);
  const ghost = useTransform(progress, [0, 0.2], [0, 1]);
  const [landed, setLanded] = useState(progress.get() > 0.92);
  useMotionValueEvent(progress, "change", (v) => setLanded(v > 0.92));

  // The travelling card sits over the first slot of "In Review"; measure where that is.
  const boardRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    const board = boardRef.current;
    const list = listRef.current;
    if (!board || !list) return;
    const measure = () => setTop(list.offsetTop);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(board);
    return () => ro.disconnect();
  }, []);

  const counts: Record<Stage, number> = {
    TODO: 2,
    IN_PROGRESS: 2,
    IN_REVIEW: landed ? 1 : 2,
    DONE: landed ? 3 : 2,
  };
  const total = 8;

  return (
    <div
      className="flex h-full w-full overflow-hidden rounded-[1.4rem] border border-[#D5DCE6] bg-[#ECEFF4] text-left shadow-[0_40px_90px_-40px_rgba(15,23,42,0.45)] dark:border-white/[0.08] dark:bg-[#0A0B0E] dark:shadow-[0_40px_90px_-30px_rgba(0,0,0,0.9)]"
      role="img"
      aria-label="Taskquay project board: the task Release notes v2.4 moves from In Review to Done."
    >
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <p className="truncate text-[18px] font-semibold tracking-tight text-[#20232B] sm:text-[22px]">Website relaunch</p>
              <span className="font-mono text-xs text-[#9CA3AF]">WEB</span>
            </div>
            <p className="mt-0.5 hidden text-[12.5px] text-[#737987] sm:block">Sprint 14 · 8 tasks · due Dec 18</p>
          </div>
          <div className="dm-well hidden items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-1 sm:inline-flex">
            {VIEW_TABS.map(({ label, icon: Icon }, i) => (
              <span
                key={label}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium",
                  i === 0
                    ? "bg-white text-[#20232B] shadow-subtle dark:border dark:border-white/[0.08] dark:bg-[#1C1F26] dark:text-[#ECEEF2] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    : "text-[#737987]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </span>
            ))}
          </div>
        </div>

        <div ref={boardRef} className="relative mt-4 grid flex-1 grid-cols-2 sm:mt-5 sm:grid-cols-4">
          {STAGES.map((stage) => (
            <div
              key={stage.id}
              className={cn("flex-col px-1.5", stage.id === "TODO" || stage.id === "IN_PROGRESS" ? "hidden sm:flex" : "flex")}
            >
              <StageHeader stage={stage} count={counts[stage.id]} share={Math.round((counts[stage.id] / total) * 100)} />
              <div ref={stage.id === "IN_REVIEW" ? listRef : undefined} className="flex flex-col" style={{ gap: GAP }}>
                {stage.id === "IN_REVIEW" ? (
                  <motion.div
                    className="rounded-[22px] border border-[#EAECF0]/80 bg-[#F3F4F6]/60 shadow-[inset_0_2px_10px_rgba(0,0,0,0.06)] dark:border-white/[0.06] dark:bg-white/[0.025]"
                    style={{ height: CARD_H, opacity: ghost }}
                  />
                ) : null}
                {stage.id === "DONE" ? <motion.div style={{ height: gap, marginBottom: -GAP }} aria-hidden="true" /> : null}
                {CARDS[stage.id].map((c) => (
                  <TaskCard key={c.key} card={c} stage={stage.id} />
                ))}
              </div>
            </div>
          ))}

          {/* Travelling card: wrapper is exactly one column wide, so x: 100% = one column right. */}
          <motion.div
            className="pointer-events-none absolute left-0 w-1/2 px-1.5 sm:left-1/2 sm:w-1/4"
            style={{ x, top }}
          >
            <motion.div style={{ scale: lift, rotate: tilt }}>
              <TaskCard card={MOVING} stage={landed ? "DONE" : "IN_REVIEW"} lifted={!landed} />
            </motion.div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
