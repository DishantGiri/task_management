"use client";

import { useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Info,
  Medal,
  Search,
  Sparkles,
  Trophy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  LeaderboardDataset,
  LeaderboardEntry,
  LeaderboardPeriod,
} from "@/lib/queries/leaderboard";
import { UserAvatar } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const PERIOD_OPTIONS: { value: LeaderboardPeriod; label: string }[] = [
  { value: "all", label: "All Time" },
  { value: "month", label: "This Month" },
  { value: "week", label: "This Week" },
];

const PODIUM_STYLES = [
  {
    rank: 1,
    badgeBg:
      "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-500/40",
    ring: "ring-2 ring-amber-400/70 dark:ring-amber-400/60",
    cardBorder:
      "border-amber-300/80 bg-gradient-to-b from-amber-50/60 via-white to-white dark:border-amber-500/35 dark:from-[#261E14] dark:via-[#14161C] dark:to-[#13151A]",
    icon: Crown,
    iconColor: "text-amber-500 dark:text-amber-400",
    label: "1st Place",
  },
  {
    rank: 2,
    badgeBg:
      "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-500/40",
    ring: "ring-2 ring-slate-300/80 dark:ring-slate-400/50",
    cardBorder:
      "border-slate-200 bg-gradient-to-b from-slate-50/70 via-white to-white dark:border-white/[0.1] dark:from-[#1A1D24] dark:via-[#14161C] dark:to-[#13151A]",
    icon: Medal,
    iconColor: "text-slate-400 dark:text-slate-300",
    label: "2nd Place",
  },
  {
    rank: 3,
    badgeBg:
      "bg-[#FBF2EC] text-[#9E4F1E] border-[#E8C5AD] dark:bg-[#2A1E17] dark:text-[#E29763] dark:border-[#E29763]/40",
    ring: "ring-2 ring-[#B55E27]/60 dark:ring-[#E29763]/55",
    cardBorder:
      "border-[#E8C5AD]/80 bg-gradient-to-b from-[#FBF2EC]/60 via-white to-white dark:border-[#E29763]/30 dark:from-[#231914] dark:via-[#14161C] dark:to-[#13151A]",
    icon: Award,
    iconColor: "text-[#B55E27] dark:text-[#E29763]",
    label: "3rd Place",
  },
];

export function LeaderboardClient({
  dataset,
  currentUserId,
}: {
  dataset: LeaderboardDataset;
  currentUserId: string;
}) {
  const [period, setPeriod] = useState<LeaderboardPeriod>("all");
  const [departmentId, setDepartmentId] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const rankedEntries = useMemo(() => {
    const base = dataset.periods[period] || [];
    const deptFiltered =
      departmentId === "ALL"
        ? base
        : base.filter((e) => e.departmentId === departmentId);

    // Re-rank within selected department view
    return deptFiltered.map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }));
  }, [dataset.periods, period, departmentId]);

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rankedEntries;
    return rankedEntries.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        (e.designation && e.designation.toLowerCase().includes(q)) ||
        (e.departmentName && e.departmentName.toLowerCase().includes(q))
    );
  }, [rankedEntries, search]);

  const myEntry = useMemo(
    () => rankedEntries.find((e) => e.userId === currentUserId) || null,
    [rankedEntries, currentUserId]
  );

  const top3 = rankedEntries.slice(0, 3);
  const topXp = Math.max(rankedEntries[0]?.xp || 1, 1);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-[24px] font-semibold tracking-tight text-[#20232B] dark:text-[#F4F6FA]">
              Leaderboard
            </h1>
            {/* How XP works */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="How XP works"
                  title="How XP works"
                  className="grid h-7 w-7 place-items-center rounded-full text-[#9CA3AF] transition-colors hover:bg-[#F3F4F6] hover:text-[#B55E27] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/40 dark:text-[#6B7280] dark:hover:bg-white/[0.06] dark:hover:text-[#E29763]"
                >
                  <Info className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[320px] rounded-2xl border-[#EAECF0] dark:border-white/[0.09] p-4 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
                  <p className="text-xs font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                    XP Calculation Rules
                  </p>
                </div>
                <div className="space-y-1.5 text-[11.5px] text-[#525866] dark:text-[#A8B0BE]">
                  <div className="flex justify-between">
                    <span>Mayday task completed</span>
                    <strong className="text-red-600 dark:text-red-400">+100 XP</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Urgent task completed</span>
                    <strong className="text-[#20232B] dark:text-[#F4F6FA]">+70 XP</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>High priority task completed</span>
                    <strong className="text-[#20232B] dark:text-[#F4F6FA]">+50 XP</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Medium / Low task completed</span>
                    <strong className="text-[#20232B] dark:text-[#F4F6FA]">+35 / +20 XP</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Subtask completed</span>
                    <strong className="text-[#20232B] dark:text-[#F4F6FA]">+15 XP</strong>
                  </div>
                  <div className="flex justify-between border-t border-[#EAECF0] dark:border-white/[0.07] pt-1.5">
                    <span>On-time delivery bonus</span>
                    <strong className="text-[#16A34A]">+20 XP</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Collaborated task completed</span>
                    <strong className="text-[#B55E27] dark:text-[#E29763]">+15 XP</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Daily work streak</span>
                    <strong className="text-[#B55E27] dark:text-[#E29763]">+15 XP / day</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Comments &amp; updates (max 150 XP)</span>
                    <strong className="text-[#20232B] dark:text-[#F4F6FA]">+5 XP each</strong>
                  </div>
                  <div className="flex justify-between border-t border-[#EAECF0] dark:border-white/[0.07] pt-1.5">
                    <span>Overdue ticket (incomplete / late)</span>
                    <strong className="text-red-600 dark:text-red-400">-10 to -40 XP</strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Shared overdue parent (your part done)</span>
                    <strong className="text-amber-700 dark:text-amber-400 shrink-0">25% penalty</strong>
                  </div>
                </div>
                <p className="text-[10.5px] text-[#737987] dark:text-[#8B93A3] border-t border-[#EAECF0] dark:border-white/[0.07] pt-2">
                  Every <strong>250 XP</strong> advances you to the next Level.
                </p>
              </PopoverContent>
            </Popover>
          </div>
          <p className="text-[13px] text-[#737987] dark:text-[#9CA3AF] mt-0.5">
            XP from finished tasks, on-time delivery and daily streaks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Switcher */}
          <div className="inline-flex items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#111318]">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPeriod(opt.value)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  period === opt.value
                    ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                    : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF] dark:hover:text-[#F4F6FA]"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Department Filter */}
          <Select value={departmentId} onValueChange={setDepartmentId}>
            <SelectTrigger className="h-8 w-[165px] rounded-full text-xs">
              <SelectValue placeholder="All Departments" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Departments</SelectItem>
              {dataset.departments.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Signed-in User's Personal Standing Card */}
      {myEntry && (
        <div className="dm-card rounded-2xl border border-[#F2D8C4] bg-gradient-to-r from-[#FBF2EC]/70 via-white to-white dark:border-[#E29763]/30 dark:from-[#251A13] dark:via-[#14161C] dark:to-[#13151A] px-5 py-4 shadow-subtle">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#B55E27] text-white font-bold text-sm tabular-nums shadow-xs dark:bg-[#E29763] dark:text-[#16100C]">
                #{myEntry.rank}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                    Your Standing
                  </span>
                  <span className="rounded-full bg-[#FBF2EC] border border-[#E8C5AD] px-2 py-0.5 text-[10.5px] font-semibold text-[#9E4F1E] dark:bg-[#2A1E17] dark:border-[#E29763]/35 dark:text-[#E29763]">
                    Lv.{myEntry.level} · {myEntry.levelTitle}
                  </span>
                  {myEntry.currentStreak > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:bg-amber-950/50 dark:border-amber-500/30 dark:text-amber-300">
                      <Flame className="h-3 w-3" />
                      {myEntry.currentStreak}d streak
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#525866] dark:text-[#A8B0BE]">
                  <span>
                    Tasks: <strong className="text-[#20232B] dark:text-[#F4F6FA]">+{myEntry.breakdown.tasksXp + myEntry.breakdown.subtasksXp}</strong>
                  </span>
                  <span>
                    On-time: <strong className="text-[#16A34A]">+{myEntry.breakdown.onTimeXp}</strong>
                  </span>
                  <span>
                    Collab: <strong className="text-[#20232B] dark:text-[#F4F6FA]">+{myEntry.breakdown.collabXp}</strong>
                  </span>
                  <span>
                    Streak: <strong className="text-[#B55E27] dark:text-[#E29763]">+{myEntry.breakdown.streakXp}</strong>
                  </span>
                  {myEntry.breakdown.overduePenaltyXp > 0 && (
                    <span
                      title={`${myEntry.overduePenaltyCount} full overdue · ${myEntry.sharedOverdueCount} partial shared parent`}
                    >
                      Overdue:{" "}
                      <strong className="text-red-600 dark:text-red-400">
                        -{myEntry.breakdown.overduePenaltyXp}
                      </strong>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="w-full md:w-64 shrink-0 space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-bold tabular-nums text-[#B55E27] dark:text-[#E29763]">
                  {myEntry.xp.toLocaleString()} XP
                </span>
                <span className="text-[11px] text-[#737987] dark:text-[#9CA3AF]">
                  {myEntry.levelProgress}% to Lv.{myEntry.level + 1}
                </span>
              </div>
              <Progress value={myEntry.levelProgress} className="h-2" />
            </div>
          </div>
        </div>
      )}

      {/* Top 3 Podium */}
      {top3.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {top3.map((entry, idx) => {
            const style = PODIUM_STYLES[idx] || PODIUM_STYLES[2];
            const PodiumIcon = style.icon;
            const isMe = entry.userId === currentUserId;
            return (
              <div
                key={entry.userId}
                className={cn(
                  "dm-card relative rounded-2xl border p-5 shadow-subtle transition-all",
                  style.cardBorder,
                  isMe && "ring-2 ring-[#B55E27]/40 dark:ring-[#E29763]/45"
                )}
              >
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      style.badgeBg
                    )}
                  >
                    <PodiumIcon className={cn("h-3.5 w-3.5", style.iconColor)} />
                    {style.label}
                  </span>
                  <span className="text-[11px] font-semibold text-[#737987] dark:text-[#9CA3AF]">
                    Lv.{entry.level} · {entry.levelTitle}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className={cn("rounded-full p-0.5", style.ring)}>
                    <UserAvatar
                      name={entry.name}
                      avatarUrl={entry.avatarUrl}
                      size="lg"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[15px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                        {entry.name}
                      </p>
                      {isMe && (
                        <span className="rounded-full bg-[#FBF2EC] px-1.5 py-0.2 text-[10px] font-semibold text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#E29763]">
                          You
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-[#737987] dark:text-[#9CA3AF]">
                      {entry.designation || entry.departmentName || entry.role}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between border-t border-[#EAECF0] dark:border-white/[0.08] pt-3.5">
                  <div>
                    <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[#9CA3AF]">
                      Total XP
                    </p>
                    <p className="text-2xl font-bold tabular-nums tracking-tight text-[#B55E27] dark:text-[#E29763]">
                      {entry.xp.toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 text-right text-xs">
                    <div>
                      <p className="text-[10px] text-[#9CA3AF]">Done</p>
                      <p className="font-semibold tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                        {entry.tasksCompleted + entry.subtasksCompleted}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#9CA3AF]">On-Time</p>
                      <p className="font-semibold tabular-nums text-[#16A34A]">
                        {entry.onTimeRate}%
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#9CA3AF]">Streak</p>
                      <p className="inline-flex items-center gap-0.5 font-semibold tabular-nums text-[#B55E27] dark:text-[#E29763]">
                        <Flame className="h-3 w-3" />
                        {entry.currentStreak}d
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Rankings Table */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
              Full Rankings
            </CardTitle>
            <p className="text-xs text-[#737987] mt-0.5">
              {rankedEntries.length} active{" "}
              {rankedEntries.length === 1 ? "member" : "members"} ranked by XP
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search teammate or department..."
              className="h-8 w-full rounded-full border border-[#EAECF0] bg-[#F7F8FA] pl-8 pr-3 text-xs text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:outline-none dark:border-white/[0.09] dark:bg-[#151820] dark:text-[#F4F6FA] dark:focus:border-[#E29763]/60"
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto border-t border-[#EAECF0] dark:border-white/[0.08]">
            <table className="w-full text-left border-collapse min-w-[740px]">
              <thead>
                <tr className="border-b border-[#EAECF0] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#101217] text-[11px] font-semibold uppercase tracking-wider text-[#737987]">
                  <th className="py-2.5 pl-5 pr-3 w-16">Rank</th>
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3">Level</th>
                  <th className="py-2.5 px-3">Tasks Done</th>
                  <th className="py-2.5 px-3">On-Time</th>
                  <th className="py-2.5 px-3">Streak</th>
                  <th className="py-2.5 pl-3 pr-5 w-[210px]">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] dark:divide-white/[0.07] text-[13px]">
                {visibleEntries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-xs text-[#737987]"
                    >
                      No team members match your search.
                    </td>
                  </tr>
                ) : (
                  visibleEntries.map((entry: LeaderboardEntry) => {
                    const isMe = entry.userId === currentUserId;
                    const barPct = Math.round((entry.xp / topXp) * 100);
                    return (
                      <tr
                        key={entry.userId}
                        className={cn(
                          "transition-colors hover:bg-[#F7F8FA]/80 dark:hover:bg-white/[0.03]",
                          isMe && "bg-[#FBF2EC]/45 dark:bg-[#2A1E17]/35"
                        )}
                      >
                        <td className="py-3 pl-5 pr-3">
                          <span
                            className={cn(
                              "inline-flex h-6 min-w-[28px] items-center justify-center rounded-full px-2 text-xs font-bold tabular-nums",
                              entry.rank === 1
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                                : entry.rank === 2
                                ? "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                : entry.rank === 3
                                ? "bg-[#FBF2EC] text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#E29763]"
                                : "text-[#737987] dark:text-[#9CA3AF]"
                            )}
                          >
                            #{entry.rank}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar
                              name={entry.name}
                              avatarUrl={entry.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-medium text-[#20232B] dark:text-[#F4F6FA]">
                                  {entry.name}
                                </span>
                                {isMe && (
                                  <span className="rounded-full bg-[#FBF2EC] px-1.5 py-0.2 text-[10px] font-semibold text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#E29763]">
                                    You
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-[11px] text-[#737987] dark:text-[#8B93A3]">
                                {[entry.designation, entry.departmentName]
                                  .filter(Boolean)
                                  .join(" · ") || entry.role}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-2 py-0.5 text-[11px] font-medium text-[#374151] dark:border-white/[0.08] dark:bg-[#191C23] dark:text-[#C5CBD6]">
                            Lv.{entry.level}
                            <span className="text-[#737987] dark:text-[#8B93A3]">
                              {entry.levelTitle}
                            </span>
                          </span>
                        </td>

                        <td className="py-3 px-3 text-xs">
                          <div className="inline-flex items-center gap-1.5 text-[#20232B] dark:text-[#F4F6FA] font-medium tabular-nums">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                            {entry.tasksCompleted}
                            {entry.subtasksCompleted > 0 && (
                              <span className="text-[10.5px] text-[#737987] font-normal">
                                (+{entry.subtasksCompleted} sub)
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-xs">
                          <span className="inline-flex items-center gap-1 font-medium tabular-nums text-[#16A34A]">
                            <Clock className="h-3 w-3" />
                            {entry.onTimeRate}%
                          </span>
                        </td>

                        <td className="py-3 px-3 text-xs">
                          {entry.currentStreak > 0 ? (
                            <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#B55E27] dark:text-[#E29763]">
                              <Flame className="h-3.5 w-3.5" />
                              {entry.currentStreak}d
                            </span>
                          ) : (
                            <span className="text-[#9CA3AF]">—</span>
                          )}
                        </td>

                        <td className="py-3 pl-3 pr-5">
                          <div className="flex items-center gap-2.5">
                            <Progress value={barPct} className="h-1.5 flex-1" />
                            <div className="w-20 text-right shrink-0">
                              <span className="block text-xs font-bold tabular-nums text-[#B55E27] dark:text-[#E29763]">
                                {entry.xp.toLocaleString()} XP
                              </span>
                              {entry.breakdown.overduePenaltyXp > 0 && (
                                <span
                                  title={`${entry.overduePenaltyCount} full overdue · ${entry.sharedOverdueCount} partial shared parent`}
                                  className="block text-[10px] font-medium tabular-nums text-red-600 dark:text-red-400"
                                >
                                  -{entry.breakdown.overduePenaltyXp} overdue
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
