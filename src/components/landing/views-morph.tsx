"use client";

import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import type { Priority } from "@prisma/client";
import { Calendar, CheckCircle2, ChevronDown, Clock, ListTodo, MessageSquare } from "@/components/icons";
import { PriorityBadge } from "@/components/shared/badges";
import { UserAvatar } from "@/components/ui/avatar";
import { PEOPLE, SectionHeading, useCalm, type PersonKey } from "./shared";

type ViewKey = "kanban" | "list" | "calendar" | "timeline";
type Rect = { x: number; y: number; w: number; h: number };
type Status = "todo" | "doing" | "done";

const VIEWS: { key: ViewKey; name: string; body: string }[] = [
  {
    key: "kanban",
    name: "Kanban",
    body: "Live-synced boards with drag-and-drop stages, Mayday urgency, blockers and instant subtask splitting.",
  },
  {
    key: "list",
    name: "List",
    body: "Sortable table view with quick filters, inline links, drag-and-drop attachments and subtask duplication.",
  },
  {
    key: "calendar",
    name: "Calendar",
    body: "Due dates and reminders laid out on the month, so crunch weeks show up before they hurt.",
  },
  {
    key: "timeline",
    name: "Timeline",
    body: "A Gantt-style lane for every ticket and dependency. Spot overlaps and slipping milestones early.",
  },
];

// Same stage palette, icons and surfaces as the app's kanban board.
const STATUS: Record<
  Status,
  { label: string; color: string; stage: string; icon: typeof ListTodo; iconClass: string }
> = {
  todo: {
    label: "To Do",
    color: "#94A3B8",
    stage: "dm-stage-todo",
    icon: ListTodo,
    iconClass: "bg-slate-500/10 text-slate-500 dark:bg-slate-400/12 dark:text-slate-300",
  },
  doing: {
    label: "In Progress",
    color: "#3B82F6",
    stage: "dm-stage-in-progress",
    icon: Clock,
    iconClass: "bg-blue-500/10 text-blue-600 dark:bg-blue-400/14 dark:text-blue-400",
  },
  done: {
    label: "Done",
    color: "#10B981",
    stage: "dm-stage-done",
    icon: CheckCircle2,
    iconClass: "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/14 dark:text-emerald-400",
  },
};

type Task = {
  id: string;
  key: string;
  title: string;
  who: PersonKey;
  status: Status;
  priority: Priority;
  progress: number;
  comments: number;
  due: string;
  slot: number; // position inside its kanban column
  cal: [number, number]; // [col, row]
  span: [number, number]; // [startDay, days] of a 14-day window
};

const TASKS: Task[] = [
  { id: "t1", key: "WEB-101", title: "Homepage copy", who: "meera", status: "todo", priority: "MEDIUM", progress: 0, comments: 3, due: "Dec 9", slot: 0, cal: [1, 1], span: [0, 4] },
  { id: "t2", key: "WEB-102", title: "API rate limits", who: "dev", status: "todo", priority: "HIGH", progress: 10, comments: 0, due: "Dec 12", slot: 1, cal: [4, 1], span: [3, 6] },
  { id: "t3", key: "WEB-103", title: "Billing page QA", who: "sara", status: "doing", priority: "URGENT", progress: 55, comments: 6, due: "Dec 10", slot: 0, cal: [2, 0], span: [1, 5] },
  { id: "t4", key: "WEB-104", title: "Launch email", who: "ananya", status: "doing", priority: "MEDIUM", progress: 35, comments: 2, due: "Dec 15", slot: 1, cal: [0, 2], span: [6, 4] },
  { id: "t5", key: "WEB-105", title: "Brand refresh", who: "rohan", status: "done", priority: "LOW", progress: 100, comments: 4, due: "Dec 4", slot: 0, cal: [3, 0], span: [0, 3] },
  { id: "t6", key: "WEB-106", title: "Google sign-in", who: "dev", status: "done", priority: "HIGH", progress: 100, comments: 1, due: "Dec 18", slot: 1, cal: [3, 2], span: [8, 5] },
];

const COL_X: Record<Status, number> = { todo: 2, doing: 35, done: 68 };
const CAL_W = 96 / 7;
const DAY_W = 96 / 14;

function rectFor(view: ViewKey, t: Task, i: number): Rect {
  switch (view) {
    case "kanban":
      return { x: COL_X[t.status], y: 13 + t.slot * 30, w: 30, h: 27 };
    case "list":
      return { x: 2, y: 11 + i * 13.5, w: 96, h: 12.5 };
    case "calendar":
      return { x: 2 + t.cal[0] * CAL_W + 0.6, y: 12 + t.cal[1] * 22 + 9.5, w: CAL_W - 1.2, h: 10.5 };
    case "timeline":
      return { x: 2 + t.span[0] * DAY_W, y: 14 + i * 13.5, w: t.span[1] * DAY_W - 0.6, h: 8 };
  }
}

function Who({ who, size = "sm" }: { who: PersonKey; size?: "xs" | "sm" }) {
  return (
    <UserAvatar
      name={PEOPLE[who].name}
      seed={`landing-${who}`}
      size={size}
      className={size === "xs" ? "h-5 w-5" : "h-6 w-6"}
    />
  );
}

function ProgressBar({ value, color }: { value: number; color: string }) {
  return (
    <span className="relative block h-1 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
      <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${value}%`, background: color }} />
    </span>
  );
}

/** One task, drawn the way the app draws it in each view. */
function TaskChip({ task, view, rect, calm }: { task: Task; view: ViewKey; rect: Rect; calm: boolean }) {
  const s = STATUS[task.status];
  const done = task.status === "done";
  return (
    <motion.div
      className={`${view === "timeline" ? "bg-white dark:bg-[#1A1C22]" : s.stage} absolute overflow-hidden border shadow-subtle`}
      initial={false}
      animate={{
        left: `${rect.x}%`,
        top: `${rect.y}%`,
        width: `${rect.w}%`,
        height: `${rect.h}%`,
        borderRadius: view === "timeline" ? 999 : view === "kanban" ? 16 : view === "list" ? 12 : 10,
      }}
      transition={calm ? { duration: 0 } : { type: "spring", stiffness: 170, damping: 24, mass: 0.9 }}
      style={view === "timeline" ? { borderColor: s.color } : undefined}
    >
      {view === "kanban" && (
        // Same layout as the app's kanban card: key + priority, title, then due, comments and owner.
        <div className="flex h-full flex-col px-3 pb-2 pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "#B55E27" }} />
              <span className="truncate font-mono text-[10.5px] font-medium text-[#737987]">{task.key}</span>
            </span>
            <span className="hidden shrink-0 sm:inline-flex">
              <PriorityBadge priority={task.priority} showLabel={false} />
            </span>
          </div>
          <p className="mt-1.5 truncate text-[12.5px] font-medium leading-snug" style={{ color: "var(--l-ink)" }}>
            {task.title}
          </p>
          <div className="mt-auto flex items-center justify-between gap-2 border-t border-black/[0.05] pt-1.5 dark:border-white/[0.06]">
            <span className="flex min-w-0 items-center gap-2 text-[10.5px] text-[#737987]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" /> {task.due}
              </span>
              {task.comments > 0 && (
                <span className="hidden items-center gap-0.5 sm:inline-flex">
                  <MessageSquare className="h-3 w-3" /> {task.comments}
                </span>
              )}
            </span>
            <Who who={task.who} size="xs" />
          </div>
        </div>
      )}

      {view === "list" && (
        // Same columns as the app's list view: task, owner, priority, status, due, progress.
        <div className="flex h-full items-center gap-3 px-3 text-[11.5px]">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="hidden shrink-0 font-mono text-[10.5px] text-[#737987] xl:inline">{task.key}</span>
            <span
              className={`truncate font-medium ${done ? "line-through decoration-[#737987]/70" : ""}`}
              style={{ color: done ? "var(--l-muted)" : "var(--l-ink)" }}
            >
              {task.title}
            </span>
          </span>
          <span className="hidden w-[6.6rem] shrink-0 items-center gap-1.5 md:flex">
            <Who who={task.who} size="xs" />
            <span className="truncate text-[11px]" style={{ color: "var(--l-ink-2)" }}>
              {PEOPLE[task.who].name}
            </span>
          </span>
          <span className="hidden w-[4.6rem] shrink-0 sm:block">
            <PriorityBadge priority={task.priority} />
          </span>
          <span className="flex w-[6.2rem] shrink-0 items-center justify-between rounded-md border border-black/[0.08] px-2 py-0.5 text-[11px] dark:border-white/[0.1]" style={{ color: "var(--l-ink-2)" }}>
            {s.label}
            <ChevronDown className="h-3 w-3 opacity-60" />
          </span>
          <span className="hidden w-12 shrink-0 text-[11px] lg:block" style={{ color: "var(--l-muted)" }}>
            {task.due}
          </span>
          <span className="hidden w-12 shrink-0 items-center gap-1.5 lg:flex">
            <ProgressBar value={task.progress} color="#B55E27" />
          </span>
        </div>
      )}

      {view === "calendar" && (
        <div className="flex h-full items-center gap-1.5 px-1.5">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: s.color }} />
          <span className="truncate text-[10.5px] font-medium" style={{ color: "var(--l-ink)" }}>
            {task.title}
          </span>
        </div>
      )}

      {view === "timeline" && (
        // The app's timeline bar: status-coloured outline, progress fill, title and %.
        <>
          <span
            className="absolute inset-y-0 left-0 opacity-20"
            style={{ width: `${Math.max(12, task.progress)}%`, background: s.color }}
          />
          <span className="relative flex h-full items-center justify-between gap-1.5 px-2.5">
            <span className="truncate text-[11px] font-medium" style={{ color: "var(--l-ink)" }}>
              {task.title}
            </span>
            <span className="shrink-0 text-[10px] font-semibold" style={{ color: "var(--l-muted)" }}>
              {task.progress}%
            </span>
          </span>
        </>
      )}
    </motion.div>
  );
}

function Chrome({ view }: { view: ViewKey }) {
  const muted = { color: "var(--l-muted)" };
  if (view === "kanban") {
    return (
      <>
        {(Object.keys(COL_X) as Status[]).map((st) => (
          <div key={st} className="absolute" style={{ left: `${COL_X[st]}%`, width: "30%", top: "3%" }}>
            <div className="flex items-center gap-2 px-1 py-1">
              {(() => {
                const Icon = STATUS[st].icon;
                return (
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ${STATUS[st].iconClass}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                );
              })()}
              <span className="truncate text-[0.8rem] font-semibold">{STATUS[st].label}</span>
              <span className="rounded-full bg-black/[0.05] px-1.5 text-[0.68rem] font-medium tabular-nums dark:bg-white/[0.06]" style={muted}>
                2
              </span>
            </div>
            <div className="mx-1 mt-1.5 h-[2px] rounded-full" style={{ background: STATUS[st].color, opacity: 0.7 }} />
          </div>
        ))}
      </>
    );
  }
  if (view === "list") {
    return (
      <>
        <div
          className="absolute inset-x-[2%] top-[3.5%] flex items-center gap-3 px-3 text-[0.62rem] font-semibold uppercase tracking-[0.06em]"
          style={muted}
        >
          <span className="flex-1">Task</span>
          <span className="hidden w-[6.6rem] md:block">Assignee</span>
          <span className="hidden w-[4.6rem] sm:block">Priority</span>
          <span className="w-[6.2rem]">Status</span>
          <span className="hidden w-12 lg:block">Due</span>
          <span className="hidden w-12 lg:block">Progress</span>
        </div>
        <div className="absolute inset-x-[2%] top-[9.5%] h-px" style={{ background: "var(--l-line)" }} />
      </>
    );
  }
  if (view === "calendar") {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return (
      <>
        {days.map((d, i) => (
          <span
            key={d}
            className="tg-mono absolute top-[4%] !text-[0.66rem] uppercase"
            style={{ ...muted, left: `${2 + i * CAL_W + 0.8}%` }}
          >
            {d.slice(0, 1)}
            <span className="hidden sm:inline">{d.slice(1)}</span>
          </span>
        ))}
        {Array.from({ length: 28 }).map((_, i) => {
          const c = i % 7;
          const r = Math.floor(i / 7);
          return (
            <div
              key={i}
              className="absolute border"
              style={{
                left: `${2 + c * CAL_W}%`,
                top: `${12 + r * 22}%`,
                width: `${CAL_W}%`,
                height: "22%",
                borderColor: "var(--l-line)",
                background: c > 4 ? "var(--l-surface-2)" : undefined,
              }}
            >
              <span className="tg-mono absolute left-1.5 top-1 !text-[0.64rem]" style={muted}>
                {i + 1}
              </span>
            </div>
          );
        })}
      </>
    );
  }
  return (
    <>
      {Array.from({ length: 14 }).map((_, i) => (
        <div key={i} className="absolute bottom-[2%] top-[3%]" style={{ left: `${2 + i * DAY_W}%`, width: `${DAY_W}%` }}>
          <span className="tg-mono block text-center !text-[0.62rem]" style={muted}>
            {i + 1}
          </span>
          <div className="absolute bottom-0 left-0 top-[7%] w-px" style={{ background: "var(--l-line)" }} />
        </div>
      ))}
      <div
        className="absolute bottom-[2%] top-[8%] w-0.5 rounded-full"
        style={{ left: `${2 + 7.5 * DAY_W}%`, background: "var(--l-copper)" }}
      >
        <span
          className="tg-mono absolute -left-5 -top-5 rounded-full px-1.5 !text-[0.6rem] font-semibold text-white"
          style={{ background: "#B55E27" }}
        >
          Today
        </span>
      </div>
    </>
  );
}

function Stage({ view, calm }: { view: ViewKey; calm: boolean }) {
  return (
    <div
      className="tg-surface relative h-full w-full overflow-hidden rounded-[1.6rem]"
      role="img"
      aria-label={`The same six tasks shown in the ${view} view.`}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={view}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: calm ? 0 : 0.35 }}
        >
          <Chrome view={view} />
        </motion.div>
      </AnimatePresence>
      {TASKS.map((t, i) => (
        <TaskChip key={t.id} task={t} view={view} rect={rectFor(view, t, i)} calm={calm} />
      ))}
    </div>
  );
}

function RailItem({
  v,
  i,
  active,
  fill,
  onSelect,
}: {
  v: (typeof VIEWS)[number];
  i: number;
  active: boolean;
  fill: MotionValue<number> | number;
  onSelect: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        className="tg-link group relative block w-full py-4 pl-6 text-left"
      >
        <span className="absolute bottom-2 left-0 top-2 w-[3px] overflow-hidden rounded-full" style={{ background: "var(--l-line)" }}>
          <motion.span
            className="block h-full w-full origin-top rounded-full"
            style={{ background: "var(--l-copper)", scaleY: fill }}
          />
        </span>
        <span className="flex items-baseline gap-3">
          <span className="tg-mono" style={{ color: active ? "var(--l-copper)" : "var(--l-muted)" }}>
            0{i + 1}
          </span>
          <span
            className="text-[1.15rem] font-bold tracking-tight transition-colors"
            style={{ color: active ? "var(--l-ink)" : "var(--l-muted)" }}
          >
            {v.name}
          </span>
        </span>
        <span
          className="mt-1 block max-w-[22rem] pl-9 text-[0.94rem] leading-relaxed transition-opacity"
          style={{ color: "var(--l-ink-2)", opacity: active ? 1 : 0.45 }}
        >
          {v.body}
        </span>
      </button>
    </li>
  );
}

function useSegmentFill(p: MotionValue<number>, i: number) {
  return useTransform(p, [i / 4, (i + 1) / 4], [0, 1]);
}

export function ViewsMorph() {
  const calm = useCalm();
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const f0 = useSegmentFill(scrollYProgress, 0);
  const f1 = useSegmentFill(scrollYProgress, 1);
  const f2 = useSegmentFill(scrollYProgress, 2);
  const f3 = useSegmentFill(scrollYProgress, 3);
  const fills = [f0, f1, f2, f3];

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    if (calm) return;
    setActive(Math.max(0, Math.min(3, Math.floor(v * 4))));
  });

  const select = (i: number) => {
    if (calm || !ref.current) {
      setActive(i);
      return;
    }
    const el = ref.current;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const travel = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + travel * ((i + 0.5) / 4), behavior: "smooth" });
  };

  const view = VIEWS[active].key;

  return (
    <section
      id="views"
      ref={ref}
      aria-labelledby="views-title"
      className={calm ? "relative py-24" : "relative h-[420vh]"}
    >
      <div className={calm ? "" : "sticky top-0 flex h-[100svh] items-center"}>
        <div className="mx-auto grid w-full max-w-[1240px] gap-6 px-5 pt-16 md:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] lg:gap-14">
          <div className="flex flex-col justify-center">
            <SectionHeading
              id="views-title"
              index="Projects & tasks"
              title={
                <>
                  Same work.
                  <br />
                  <span style={{ color: "var(--l-muted)" }}>Four ways to read it.</span>
                </>
              }
            />
            <ul className="mt-8 hidden lg:block">
              {VIEWS.map((v, i) => (
                <RailItem
                  key={v.key}
                  v={v}
                  i={i}
                  active={i === active}
                  fill={calm ? (i === active ? 1 : 0) : fills[i]}
                  onSelect={() => select(i)}
                />
              ))}
            </ul>
            <div className="mt-6 lg:hidden">
              <div className="tg-well flex gap-1 overflow-x-auto rounded-full p-1" role="group" aria-label="Project views">
                {VIEWS.map((v, i) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => select(i)}
                    aria-pressed={i === active}
                    className="tg-link flex-1 rounded-full px-3 py-1.5 text-center !text-[0.86rem] font-semibold"
                    style={
                      i === active
                        ? { background: "var(--l-surface)", color: "var(--l-copper)", boxShadow: "0 1px 3px rgba(0,0,0,.14)" }
                        : undefined
                    }
                  >
                    {v.name}
                  </button>
                ))}
              </div>
              <p className="mt-3 min-h-[3rem] text-[0.94rem] leading-relaxed" style={{ color: "var(--l-ink-2)" }}>
                {VIEWS[active].body}
              </p>
            </div>
          </div>
          <div className="h-[min(48svh,420px)] sm:h-[min(56svh,520px)] lg:h-[min(68svh,600px)]">
            <Stage view={view} calm={calm} />
          </div>
        </div>
      </div>
    </section>
  );
}
