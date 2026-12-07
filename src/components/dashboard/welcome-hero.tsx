"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface SituationContext {
  maydayCount: number;
  overdueTasks: number;
  pendingTasks: number;
  completedTasks: number;
  totalTasks: number;
  completionRate: number;
  currentStreak: number;
  completedToday: boolean;
}

interface SituationalMessage {
  line: string;
  source: string;
}

function getSalutation(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 22) return "Good evening";
  return "Burning the midnight oil";
}

function pickSituationalMessage(
  ctx: SituationContext,
  now: Date
): SituationalMessage {
  const hour = now.getHours();
  const day = now.getDay(); // 0=Sun, 1=Mon, ..., 5=Fri

  // 1. Highest urgency: open MAYDAY tasks
  if (ctx.maydayCount > 0) {
    return {
      line: `Houston, we have a Mayday — ${ctx.maydayCount} same-day ${
        ctx.maydayCount === 1 ? "mission needs" : "missions need"
      } your hero arc before clock-out.`,
      source: "Apollo 13",
    };
  }

  // 2. Overdue tasks need attention
  if (ctx.overdueTasks > 0) {
    return {
      line: `Fire up the DeLorean — ${ctx.overdueTasks} overdue ${
        ctx.overdueTasks === 1 ? "task is" : "tasks are"
      } waiting to be brought back on schedule.`,
      source: "Back to the Future",
    };
  }

  // 3. Everything cleared (zero pending tasks!)
  if (ctx.pendingTasks === 0 && ctx.completedTasks > 0) {
    return {
      line: "All caught up with zero pending tasks. Treat yo' self — you've earned it.",
      source: "Parks & Rec",
    };
  }

  // 4. Long streak milestone (7+ days)
  if (ctx.currentStreak >= 7) {
    return {
      line: `${ctx.currentStreak} consecutive days of momentum — even Goku doesn't hold a power-up this steady.`,
      source: "Dragon Ball",
    };
  }

  // 5. High completion velocity (80%+)
  if (ctx.completionRate >= 80 && ctx.totalTasks >= 3) {
    return {
      line: `Cool, cool, cool, cool — ${ctx.completionRate}% completion rate. No doubt, no doubt.`,
      source: "Brooklyn Nine-Nine",
    };
  }

  // 6. Active 3–6 day streak
  if (ctx.currentStreak >= 3) {
    return {
      line: `This is the way. ${ctx.currentStreak} days straight of steady, drama-free delivery.`,
      source: "The Mandalorian",
    };
  }

  // 7. Friday afternoon
  if (day === 5 && hour >= 13) {
    return {
      line: "One does not simply push to production on a Friday afternoon without QA — finish strong.",
      source: "Lord of the Rings",
    };
  }

  // 8. Monday morning
  if (day === 1 && hour < 12) {
    return {
      line: "New week, clean slate. Believe — Ted Lasso says this sprint is already yours.",
      source: "Ted Lasso",
    };
  }

  // 9. Already completed work today
  if (ctx.completedToday) {
    return {
      line: "Suit's charged and you're already on the board today — keep the velocity rolling.",
      source: "Iron Man",
    };
  }

  // 10. Late night work
  if (hour >= 22 || hour < 5) {
    return {
      line: "The night is dark and full of deadlines — good thing you've got this under control.",
      source: "Game of Thrones",
    };
  }

  // 11. Time-of-day contextual fallbacks
  if (hour < 12) {
    return {
      line:
        ctx.pendingTasks > 0
          ? `Do or do not — ${ctx.pendingTasks} open ${
              ctx.pendingTasks === 1 ? "task" : "tasks"
            } ready to conquer today.`
          : "Do or do not — a fresh morning to set the pace for the day.",
      source: "Star Wars",
    };
  }

  if (hour < 17) {
    return {
      line:
        ctx.pendingTasks > 0
          ? `You miss 100% of the tickets you don't move to Done — ${ctx.pendingTasks} still in play.`
          : "With great focus comes great velocity. Let's make the afternoon count.",
      source: ctx.pendingTasks > 0 ? "The Office" : "Spider-Man",
    };
  }

  return {
    line: "Avengers, assemble your final updates — wrapping up the day on a win.",
    source: "Avengers",
  };
}

export function WelcomeHero({
  firstName,
  roleLabel,
  isEmployee,
  isAdmin,
  situation,
}: {
  firstName: string;
  roleLabel: string;
  isEmployee: boolean;
  isAdmin: boolean;
  situation: SituationContext;
}) {
  const [salutation, setSalutation] = useState("Welcome back");
  const [message, setMessage] = useState<SituationalMessage>(() =>
    pickSituationalMessage(situation, new Date())
  );

  useEffect(() => {
    const now = new Date();
    setSalutation(getSalutation(now.getHours()));
    setMessage(pickSituationalMessage(situation, now));
  }, [situation]);

  return (
    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#F2D8C4] bg-[#FBF2EC] px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#9E4F1E] dark:border-[#E29763]/35 dark:bg-[#2A1E17] dark:text-[#E29763]">
            {roleLabel}
          </span>
          {situation.currentStreak >= 3 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
              {situation.currentStreak}-day streak active
            </span>
          )}
        </div>

        <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-tight text-[#20232B] dark:text-[#F4F6FA]">
          {salutation},{" "}
          <span className="text-[#B55E27] dark:text-[#E29763]">{firstName}</span>
        </h1>

        <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#525866] dark:text-[#A8B0BE]">
          <span className="leading-snug">&ldquo;{message.line}&rdquo;</span>
          <span className="inline-flex items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-2 py-0.5 text-[10.5px] font-medium text-[#737987] dark:border-white/[0.08] dark:bg-[#191C23] dark:text-[#9CA3AF]">
            {message.source}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Link
          href="/tasks?scope=mine"
          data-kubai-trigger
          className="dm-pill inline-flex h-9 items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-4 text-xs font-medium text-[#20232B] hover:bg-[#F7F8FA] transition-all"
        >
          My Tasks
          <ArrowRight className="h-3.5 w-3.5 text-[#737987]" />
        </Link>
        {!isEmployee && (
          <Link
            href="/reports"
            className="dm-pill-accent inline-flex h-9 items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-4 text-xs font-medium text-[#20232B] hover:bg-[#F7F8FA] transition-all"
          >
            {isAdmin ? "Full Reports" : "Project Reports"}
          </Link>
        )}
      </div>
    </div>
  );
}
