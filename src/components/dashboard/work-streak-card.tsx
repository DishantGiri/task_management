"use client";

import { Check, Flame, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserWorkStreak } from "@/lib/queries/streak";

export function WorkStreakCard({ streak }: { streak: UserWorkStreak }) {
  const {
    currentStreak,
    longestStreak,
    completedToday,
    completedTodayCount,
    last7Days,
  } = streak;

  const isHot = currentStreak >= 3;
  const encouragement =
    currentStreak === 0
      ? "Complete a task or update today to ignite your daily work streak."
      : completedToday
      ? currentStreak >= 7
        ? `Unstoppable momentum — ${currentStreak} consecutive days of completed work!`
        : currentStreak >= 3
        ? `You're on a roll! ${completedTodayCount} completed ${
            completedTodayCount === 1 ? "activity" : "activities"
          } logged today.`
        : `Great start! You've already logged completed work today.`
      : `Keep your ${currentStreak}-day streak alive by completing a task today.`;

  return (
    <div className="dm-card relative overflow-hidden rounded-2xl border border-[#EAECF0] bg-white px-5 py-4 shadow-subtle dark:border-white/[0.08] dark:bg-[#13151A]">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: Flame + Streak Count + Message */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={cn(
              "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-colors",
              currentStreak > 0
                ? "border-[#B55E27]/35 bg-gradient-to-br from-[#FBF2EC] to-[#F4D9C4] text-[#B55E27] dark:border-[#E29763]/40 dark:from-[#2C1E16] dark:to-[#3E271A] dark:text-[#E29763]"
                : "border-[#EAECF0] bg-[#F7F8FA] text-[#9CA3AF] dark:border-white/[0.08] dark:bg-[#1A1D24] dark:text-[#6B7280]"
            )}
          >
            <Flame
              className={cn(
                "h-6 w-6",
                isHot && "fill-current"
              )}
            />
            {completedToday && (
              <span
                title="Active today"
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#16A34A] text-white ring-2 ring-white dark:ring-[#13151A]"
              >
                <Check className="h-2.5 w-2.5 stroke-[3]" />
              </span>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[19px] font-bold tracking-tight tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                {currentStreak}{" "}
                <span className="text-[14px] font-semibold text-[#525866] dark:text-[#A8B0BE]">
                  {currentStreak === 1 ? "Day Streak" : "Day Streak"}
                </span>
              </span>

              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                  completedToday
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-500/30"
                    : currentStreak > 0
                    ? "bg-[#FBF2EC] text-[#9E4F1E] border border-[#F2D8C4] dark:bg-[#2A1E17] dark:text-[#E29763] dark:border-[#E29763]/30"
                    : "bg-[#F3F4F6] text-[#737987] dark:bg-white/[0.06] dark:text-[#9CA3AF]"
                )}
              >
                {completedToday
                  ? "Active today"
                  : currentStreak > 0
                  ? "Log work today"
                  : "Start today"}
              </span>

              {longestStreak > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-2 py-0.5 text-[10.5px] font-medium text-[#525866] dark:border-white/[0.08] dark:bg-[#191C23] dark:text-[#A8B0BE]">
                  <Trophy className="h-3 w-3 text-[#B55E27] dark:text-[#E29763]" />
                  Best: {longestStreak}d
                </span>
              )}
            </div>

            <p className="mt-0.5 text-xs text-[#737987] dark:text-[#9CA3AF] truncate">
              {encouragement}
            </p>
          </div>
        </div>

        {/* Right: 7-Day Activity Strip */}
        <div className="flex items-center gap-1.5 shrink-0">
          {last7Days.map((day) => (
            <div
              key={day.date}
              title={`${day.date}${day.active ? " — Completed activity" : " — No completed activity"}`}
              className="flex flex-col items-center gap-1"
            >
              <div
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold transition-all",
                  day.active
                    ? "bg-[#B55E27] text-white shadow-xs dark:bg-[#E29763] dark:text-[#14100D]"
                    : day.isToday
                    ? "border border-dashed border-[#B55E27]/60 bg-[#FBF2EC]/60 text-[#9E4F1E] dark:border-[#E29763]/55 dark:bg-[#2A1E17]/50 dark:text-[#E29763]"
                    : "border border-[#EAECF0] bg-[#F7F8FA] text-[#9CA3AF] dark:border-white/[0.08] dark:bg-[#1A1D24] dark:text-[#6B7280]"
                )}
              >
                {day.active ? (
                  <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-40" />
                )}
              </div>
              <span
                className={cn(
                  "text-[10px] font-medium",
                  day.isToday
                    ? "text-[#B55E27] dark:text-[#E29763] font-semibold"
                    : "text-[#9CA3AF] dark:text-[#7B8394]"
                )}
              >
                {day.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
