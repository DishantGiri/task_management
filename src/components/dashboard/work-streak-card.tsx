"use client";

import { useState } from "react";
import { Flame, Trophy } from "@/components/icons";
import { cn } from "@/lib/utils";
import type { UserWorkStreak } from "@/lib/queries/streak";

export function WorkStreakCard({
  streak,
  className,
}: {
  streak: UserWorkStreak;
  className?: string;
}) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>("ALL");

  const activeProject =
    selectedProjectId === "ALL"
      ? null
      : streak.projectStreaks.find((p) => p.projectId === selectedProjectId) ??
        null;

  const activeMetrics = activeProject ?? streak;

  const {
    currentStreak,
    longestStreak,
    completedToday,
    completedTodayCount,
    isTodayHoliday,
    todayHolidayName,
    last7Days,
  } = activeMetrics;

  const activeDaysCount = last7Days.filter((d) => d.active).length;
  const holidaysInLast7 = last7Days.filter((d) => d.isHoliday).length;
  const workdaysInLast7 = Math.max(1, 7 - holidaysInLast7);

  const scopeLabel = activeProject ? activeProject.projectName : null;

  const encouragement =
    currentStreak === 0
      ? isTodayHoliday
        ? `Enjoy ${todayHolidayName || "the holiday"} — streaks pause on office holidays.`
        : scopeLabel
        ? `Log work in ${scopeLabel} today to start its streak.`
        : "Complete a task today to ignite your streak."
      : completedToday
      ? currentStreak >= 7
        ? scopeLabel
          ? `Unstoppable on ${scopeLabel} — ${currentStreak} days straight.`
          : `Unstoppable — ${currentStreak} days straight of completed work.`
        : currentStreak >= 3
        ? `On a roll — ${completedTodayCount} ${
            completedTodayCount === 1 ? "activity" : "activities"
          } logged today.`
        : scopeLabel
        ? `Momentum locked in on ${scopeLabel} today.`
        : "Momentum locked in — completed work logged today."
      : isTodayHoliday
      ? `${todayHolidayName || "Holiday"} — your ${currentStreak}-day streak is protected today.`
      : `Keep your ${currentStreak}-day${
          scopeLabel ? ` ${activeProject?.projectCode}` : ""
        } streak alive before day end.`;

  return (
    <div
      data-kubai-trigger
      className={cn(
        "dm-card relative flex flex-col overflow-hidden rounded-[24px] border border-[#EAECF0] bg-white p-6 dark:border-white/[0.08] dark:bg-[#13151A]",
        className
      )}
    >
      {/* Subtle ambient warm copper glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-8 -top-10 h-32 w-32 rounded-full bg-[#B55E27]/[0.07] dark:bg-[#E29763]/[0.10] blur-2xl"
      />

      {/* Top Header */}
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors",
              currentStreak > 0
                ? "bg-[#FBF2EC] text-[#B55E27] dark:bg-[#E29763]/[0.14] dark:text-[#E8A677]"
                : "bg-[#F3F4F6] text-[#9CA3AF] dark:bg-white/[0.05] dark:text-[#6B7280]"
            )}
          >
            <Flame className="h-5 w-5" />
          </div>

          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[26px] font-bold leading-none tracking-tight tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                {currentStreak}
              </span>
              <span className="text-[13px] font-medium text-[#525866] dark:text-[#9FA6B5]">
                {activeProject ? `${activeProject.projectCode} Streak` : "Day Streak"}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-[#737987] dark:text-[#8E95A4] line-clamp-1">
              {encouragement}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0 text-right">
          <span
            className={cn(
              "text-[11.5px] font-semibold",
              completedToday
                ? "text-emerald-600 dark:text-emerald-400"
                : isTodayHoliday
                ? "text-sky-600 dark:text-sky-400"
                : currentStreak > 0
                ? "text-[#B55E27] dark:text-[#E8A677]"
                : "text-[#737987] dark:text-[#8E95A4]"
            )}
          >
            {completedToday
              ? "Active today"
              : isTodayHoliday
              ? "Holiday · Safe"
              : currentStreak > 0
              ? "Log today"
              : "Start today"}
          </span>
          {longestStreak > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#737987] dark:text-[#8E95A4] tabular-nums">
              <Trophy className="h-3 w-3 text-[#B55E27] dark:text-[#E29763]" />
              Best {longestStreak}d
            </span>
          )}
        </div>
      </div>

      {/* Project-Basis Streak Switcher */}
      {streak.projectStreaks.length > 0 && (
        <div className="relative mt-4 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setSelectedProjectId("ALL")}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
              selectedProjectId === "ALL"
                ? "border-[#B55E27]/40 bg-[#FBF2EC] text-[#9E4F1E] dark:border-[#E29763]/40 dark:bg-[#E29763]/15 dark:text-[#E8A677]"
                : "border-[#EAECF0] bg-[#F7F8FA] text-[#525866] hover:text-[#20232B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#9FA6B5] dark:hover:text-white"
            )}
          >
            All
            <span className="tabular-nums opacity-80">{streak.currentStreak}d</span>
          </button>

          {streak.projectStreaks.slice(0, 6).map((proj) => {
            const isSelected = selectedProjectId === proj.projectId;
            return (
              <button
                key={proj.projectId}
                type="button"
                title={`${proj.projectName} — ${proj.currentStreak}d current · ${proj.longestStreak}d best`}
                onClick={() => setSelectedProjectId(proj.projectId)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  isSelected
                    ? "border-[#B55E27]/40 bg-[#FBF2EC] text-[#9E4F1E] dark:border-[#E29763]/40 dark:bg-[#E29763]/15 dark:text-[#E8A677]"
                    : "border-[#EAECF0] bg-[#F7F8FA] text-[#525866] hover:text-[#20232B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#9FA6B5] dark:hover:text-white"
                )}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: proj.projectColor }}
                />
                <span className="font-mono text-[10.5px]">{proj.projectCode}</span>
                <span className="tabular-nums opacity-80">
                  {proj.currentStreak}d
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Bottom: Borderless 7-Day Vertical Momentum Bars */}
      <div className="relative mt-5 flex flex-1 flex-col pt-4 border-t border-[#EAECF0] dark:border-white/[0.07]">
        <div className="mb-3 flex items-center justify-between text-[11.5px]">
          <span className="font-medium text-[#737987] dark:text-[#8E95A4]">
            {activeProject
              ? `${activeProject.projectCode} · 7-day consistency`
              : "7-day consistency"}
          </span>
          <span className="font-semibold tabular-nums text-[#20232B] dark:text-[#E5E8F0]">
            {holidaysInLast7 > 0 && activeDaysCount <= workdaysInLast7
              ? `${activeDaysCount} of ${workdaysInLast7} workdays`
              : `${activeDaysCount} of 7 days`}
          </span>
        </div>

        <div className="grid flex-1 grid-cols-7 gap-2.5 items-stretch">
          {last7Days.map((day) => (
            <div
              key={day.date}
              title={`${day.date}${
                day.active
                  ? day.isHoliday
                    ? ` — Active on ${day.holidayName || "Holiday"}`
                    : " — Completed activity"
                  : day.isHoliday
                  ? ` — ${day.holidayName || "Holiday"} (streak protected)`
                  : " — No completed activity"
              }`}
              className="flex flex-col items-center gap-2.5"
            >
              <div className="flex flex-1 min-h-[96px] w-full items-end justify-center">
                <div
                  className={cn(
                    "w-full max-w-[28px] rounded-full transition-all duration-300",
                    day.active
                      ? "h-full bg-gradient-to-t from-[#B55E27] to-[#E29763] shadow-[0_8px_20px_-6px_rgba(226,151,99,0.55)]"
                      : day.isHoliday
                      ? "h-10 border border-dashed border-sky-400/50 bg-sky-500/15 dark:border-sky-400/40 dark:bg-sky-400/15"
                      : day.isToday
                      ? "h-8 bg-[#B55E27]/25 dark:bg-[#E29763]/25"
                      : "h-3 bg-[#E2E8F0] dark:bg-white/[0.08]"
                  )}
                />
              </div>
              <span
                className={cn(
                  "text-[11px] font-medium",
                  day.isToday
                    ? "text-[#B55E27] dark:text-[#E8A677] font-semibold"
                    : day.isHoliday
                    ? "text-sky-600 dark:text-sky-400"
                    : "text-[#737987] dark:text-[#7B8394]"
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
