"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  setMonth,
  setYear,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  FolderKanban,
  Grid,
  LayeredCalendar,
  Users,
} from "@/components/icons";
import type { TaskListItem } from "@/types";
import { cn, getServerNow, isTaskOverdue } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/badges";

const DAYS_OF_WEEK = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTH_OPTIONS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

type CalendarMode = "due" | "completed";

interface CalendarDayCell {
  key: string;
  date: Date;
  label: string;
  isCurrentMonth: boolean;
  isTodayDate: boolean;
  tasks: TaskListItem[];
  hasOverdue: boolean;
  allDone: boolean;
}

interface DayTileProps {
  day: CalendarDayCell;
  isSelected: boolean;
  onHover: (key: string | null) => void;
  onSelect: (key: string) => void;
}

const DayTile: React.FC<DayTileProps> = ({
  day,
  isSelected,
  onHover,
  onSelect,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const count = day.tasks.length;
  const hasTasks = count > 0;

  return (
    <motion.button
      type="button"
      onClick={() => {
        if (day.isCurrentMonth && hasTasks) {
          onSelect(day.key);
        }
      }}
      className={cn(
        "relative flex items-center justify-center py-1 transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/40",
        day.isCurrentMonth
          ? hasTasks
            ? day.allDone
              ? "bg-emerald-50/80 border-emerald-200/90 hover:border-emerald-500 hover:bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-500/35 dark:hover:border-emerald-400/65 dark:hover:bg-emerald-950/65 cursor-pointer"
              : day.hasOverdue
              ? "bg-red-50/65 border-red-200 hover:border-red-400 hover:bg-red-50 dark:bg-red-950/35 dark:border-red-500/35 dark:hover:border-red-400/60 dark:hover:bg-red-950/55 cursor-pointer"
              : "bg-[#FDF8F4] border-[#F2D8C4] hover:border-[#B55E27] hover:bg-[#FBF2EC] dark:bg-[#231914] dark:border-[#E29763]/35 dark:hover:border-[#E29763]/60 dark:hover:bg-[#2D2018] cursor-pointer"
            : "bg-white border-[#EAECF0] hover:bg-[#F7F8FA] hover:border-[#D5D9E2]"
          : "bg-[#FAFBFC] border-[#F1F3F7] opacity-45 cursor-default",
        day.isTodayDate &&
          day.isCurrentMonth &&
          "border-[#B55E27] bg-[#FBF2EC] dark:bg-[#2A1E17] dark:border-[#E29763]/65 ring-1 ring-[#B55E27]/25 dark:ring-[#E29763]/30",
        isSelected &&
          "border-[#B55E27] bg-[#F7E6D8] dark:bg-[#332319] dark:border-[#E29763] ring-2 ring-[#B55E27]/30 dark:ring-[#E29763]/40"
      )}
      style={{ height: "4.25rem", borderRadius: 16 }}
      onMouseEnter={() => {
        setIsHovered(true);
        if (hasTasks) onHover(day.key);
      }}
      onMouseLeave={() => {
        setIsHovered(false);
        onHover(null);
      }}
      id={`day-${day.key}`}
    >
      <motion.div className="flex flex-col items-center justify-center">
        {day.isCurrentMonth && (
          <span
            className={cn(
              "text-sm font-semibold",
              day.isTodayDate
                ? "text-[#9E4F1E] dark:text-[#E29763]"
                : hasTasks && day.allDone
                ? "text-emerald-800 dark:text-emerald-200"
                : "text-[#20232B] dark:text-[#ECEEF2]"
            )}
          >
            {day.label}
          </span>
        )}
        {day.isCurrentMonth && day.isTodayDate && (
          <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#B55E27]">
            Today
          </span>
        )}
      </motion.div>

      {/* Resting task count badge */}
      {hasTasks && !isHovered && (
        <motion.div
          className={cn(
            "absolute bottom-1.5 right-1.5 flex size-5 items-center justify-center rounded-full p-1 text-[10px] font-bold text-white shadow-xs",
            day.hasOverdue
              ? "bg-[#EF4444]"
              : day.allDone
              ? "bg-[#16A34A]"
              : "bg-[#B55E27]"
          )}
          layoutId={`day-${day.key}-task-count`}
          style={{ borderRadius: 999 }}
        >
          {count}
        </motion.div>
      )}

      {/* Morphing hover count overlay */}
      <AnimatePresence>
        {hasTasks && isHovered && (
          <div className="absolute inset-0 flex size-full items-center justify-center">
            <motion.div
              className={cn(
                "flex size-10 items-center justify-center p-1 text-xs font-bold text-white shadow-md",
                day.hasOverdue
                  ? "bg-[#EF4444]"
                  : day.allDone
                  ? "bg-[#16A34A]"
                  : "bg-[#B55E27]"
              )}
              layoutId={`day-${day.key}-task-count`}
              style={{ borderRadius: 999 }}
            >
              {count}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

export function TaskCalendarView({
  tasks,
  onSelectTask,
}: {
  tasks: TaskListItem[];
  onSelectTask: (id: string) => void;
}) {
  const [cursorDate, setCursorDate] = useState(() => getServerNow());
  const [calendarMode, setCalendarMode] = useState<CalendarMode>("due");
  const [moreView, setMoreView] = useState(true);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const serverNow = getServerNow();
  const lastMonthDate = subMonths(serverNow, 1);
  const isViewingLastMonth = isSameMonth(cursorDate, lastMonthDate);
  const isViewingCurrentMonth = isSameMonth(cursorDate, serverNow);

  const yearOptions = useMemo(() => {
    const currentYear = serverNow.getFullYear();
    const years = new Set<number>([currentYear - 2, currentYear - 1, currentYear, currentYear + 1]);
    for (const t of tasks) {
      if (t.dueDate) years.add(new Date(t.dueDate).getFullYear());
      if (t.completedAt) years.add(new Date(t.completedAt).getFullYear());
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [tasks, serverNow]);

  const getTaskCalendarDate = (t: TaskListItem): string | null => {
    if (calendarMode === "completed") {
      if (t.status !== "DONE") return null;
      return t.completedAt || t.dueDate || t.updatedAt;
    }
    return t.dueDate || (t.status === "DONE" ? t.completedAt : null);
  };

  const tasksWithDates = useMemo(
    () =>
      tasks
        .map((t) => ({ task: t, dateStr: getTaskCalendarDate(t) }))
        .filter((item): item is { task: TaskListItem; dateStr: string } =>
          Boolean(item.dateStr)
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, calendarMode]
  );

  const days = useMemo<CalendarDayCell[]>(() => {
    const start = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 0 });
    const serverToday = getServerNow();

    return eachDayOfInterval({ start, end }).map((date) => {
      const isCurrentMonth = isSameMonth(date, cursorDate);
      const dayTasks = tasksWithDates
        .filter(({ dateStr }) => isSameDay(new Date(dateStr), date))
        .map(({ task }) => task);
      const hasOverdue =
        calendarMode === "due" &&
        dayTasks.some((t) => isTaskOverdue(t.dueDate, t.status));
      const allDone =
        dayTasks.length > 0 && dayTasks.every((t) => t.status === "DONE");

      return {
        key: format(date, "yyyy-MM-dd"),
        date,
        label: format(date, "dd"),
        isCurrentMonth,
        isTodayDate: isSameDay(date, serverToday),
        tasks: dayTasks,
        hasOverdue,
        allDone,
      };
    });
  }, [cursorDate, tasksWithDates, calendarMode]);

  const activeFocusDay = hoveredDay ?? selectedDay;

  const sortedTaskDays = useMemo(() => {
    const withTasks = days.filter((d) => d.isCurrentMonth && d.tasks.length > 0);
    if (!activeFocusDay) return withTasks;
    return [...withTasks].sort((a, b) => {
      if (a.key === activeFocusDay) return -1;
      if (b.key === activeFocusDay) return 1;
      return 0;
    });
  }, [days, activeFocusDay]);

  const monthStats = useMemo(() => {
    const monthTasks = days
      .filter((d) => d.isCurrentMonth)
      .flatMap((d) => d.tasks);
    const total = monthTasks.length;
    const done = monthTasks.filter((t) => t.status === "DONE").length;
    const overdue = monthTasks.filter((t) =>
      isTaskOverdue(t.dueDate, t.status)
    ).length;
    const rate = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, open: total - done, overdue, rate };
  }, [days]);

  const goPrev = () => {
    setSelectedDay(null);
    setHoveredDay(null);
    setCursorDate((d) => subMonths(d, 1));
  };

  const goNext = () => {
    setSelectedDay(null);
    setHoveredDay(null);
    setCursorDate((d) => addMonths(d, 1));
  };

  const goToday = () => {
    setSelectedDay(null);
    setHoveredDay(null);
    setCursorDate(getServerNow());
  };

  const goLastMonth = () => {
    setSelectedDay(null);
    setHoveredDay(null);
    setCursorDate(subMonths(getServerNow(), 1));
  };

  const handleToggleSelect = (key: string) => {
    setSelectedDay((prev) => (prev === key ? null : key));
    if (!moreView) setMoreView(true);
  };

  return (
    <div className="dm-card rounded-[26px] border border-[#EAECF0] bg-white p-5 sm:p-6 shadow-subtle">
      <AnimatePresence mode="wait">
        <motion.div
          className="relative flex w-full flex-col items-start gap-6 lg:flex-row"
          layout
        >
          {/* Left: Interactive Calendar Grid */}
          <motion.div
            layout
            className={cn(
              "w-full transition-all",
              moreView ? "lg:w-[58%]" : "w-full"
            )}
          >
            <motion.div
              key="calendar-view"
              className="flex w-full flex-col gap-4"
            >
              {/* Header */}
              <div className="flex flex-wrap w-full items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <motion.h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#20232B] mr-1">
                    {format(cursorDate, "MMM").toUpperCase()}{" "}
                    <span className="text-[#B55E27]/75 font-semibold">
                      {format(cursorDate, "yyyy")}
                    </span>
                  </motion.h2>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={goPrev}
                      aria-label="Previous month"
                      title="Previous month"
                      className="dm-pill inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#EAECF0] bg-[#F1F3F7] text-[#525866] hover:bg-[#E5E8EF] hover:text-[#20232B] transition-colors"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    {/* Segmented Control: Last Month | This Month */}
                    <div
                      role="group"
                      aria-label="Quick month navigation"
                      className="dm-well inline-flex items-center rounded-full bg-[#F1F3F7] dark:bg-[#0C0D10] p-1"
                    >
                      <button
                        type="button"
                        onClick={goLastMonth}
                        title={`Jump to ${format(lastMonthDate, "MMMM yyyy")}`}
                        className={cn(
                          "relative rounded-full px-2.5 py-1 text-xs transition-colors",
                          isViewingLastMonth
                            ? "font-semibold text-[#20232B] dark:text-white"
                            : "font-medium text-[#737987] hover:text-[#20232B] dark:text-[#9AA3B2] dark:hover:text-white"
                        )}
                      >
                        {isViewingLastMonth && (
                          <motion.span
                            layoutId="calendar-quick-nav-pill"
                            transition={{
                              type: "spring",
                              stiffness: 450,
                              damping: 32,
                            }}
                            className="absolute inset-0 rounded-full bg-white dark:bg-[#383F4E] shadow-xs"
                          />
                        )}
                        <span className="relative z-10">Last Month</span>
                      </button>

                      <button
                        type="button"
                        onClick={goToday}
                        title={`Jump to ${format(serverNow, "MMMM yyyy")}`}
                        className={cn(
                          "relative rounded-full px-2.5 py-1 text-xs transition-colors",
                          isViewingCurrentMonth
                            ? "font-semibold text-[#20232B] dark:text-white"
                            : "font-medium text-[#737987] hover:text-[#20232B] dark:text-[#9AA3B2] dark:hover:text-white"
                        )}
                      >
                        {isViewingCurrentMonth && (
                          <motion.span
                            layoutId="calendar-quick-nav-pill"
                            transition={{
                              type: "spring",
                              stiffness: 450,
                              damping: 32,
                            }}
                            className="absolute inset-0 rounded-full bg-white dark:bg-[#383F4E] shadow-xs"
                          />
                        )}
                        <span className="relative z-10">This Month</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={goNext}
                      aria-label="Next month"
                      title="Next month"
                      className="dm-pill inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#EAECF0] bg-[#F1F3F7] text-[#525866] hover:bg-[#E5E8EF] hover:text-[#20232B] transition-colors"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Split / Grid Toggle */}
                <button
                  type="button"
                  onClick={() => setMoreView((v) => !v)}
                  title={
                    moreView ? "Switch to calendar only" : "Show schedule panel"
                  }
                  className="dm-well relative flex items-center gap-3 rounded-full border border-[#E2E6EE] bg-[#F7F8FA] px-2.5 py-1.5 text-[#525866]"
                >
                  <Grid
                    className={cn(
                      "z-[2] h-4 w-4 transition-colors",
                      !moreView ? "text-[#B55E27] dark:text-[#F0B489]" : "text-[#737987]"
                    )}
                  />
                  <Columns3
                    className={cn(
                      "z-[2] h-4 w-4 transition-colors",
                      moreView ? "text-[#B55E27] dark:text-[#F0B489]" : "text-[#737987]"
                    )}
                  />
                  <div
                    className="dm-pill absolute left-0 h-[78%] w-7 rounded-full bg-white shadow-subtle border border-[#EAECF0] transition-transform duration-300"
                    style={{
                      top: "50%",
                      transform: moreView
                        ? "translateY(-50%) translateX(34px)"
                        : "translateY(-50%) translateX(4px)",
                    }}
                  />
                </button>
              </div>

              {/* Month/Year Jump + Due Dates vs Completed Mode Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="dm-well inline-flex items-center rounded-full bg-[#F1F3F7] dark:bg-[#0C0D10] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setCalendarMode("due");
                      setSelectedDay(null);
                    }}
                    className={cn(
                      "relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors",
                      calendarMode === "due"
                        ? "font-semibold text-[#20232B] dark:text-white"
                        : "font-medium text-[#737987] hover:text-[#20232B] dark:text-[#9AA3B2] dark:hover:text-white"
                    )}
                  >
                    {calendarMode === "due" && (
                      <motion.span
                        layoutId="calendar-mode-pill"
                        transition={{
                          type: "spring",
                          stiffness: 450,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-full bg-white dark:bg-[#383F4E] shadow-xs"
                      />
                    )}
                    <CalendarIcon className="relative z-10 h-3 w-3" />
                    <span className="relative z-10">Due Dates</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCalendarMode("completed");
                      setSelectedDay(null);
                    }}
                    className={cn(
                      "relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors",
                      calendarMode === "completed"
                        ? "font-semibold text-[#16A34A] dark:text-emerald-400"
                        : "font-medium text-[#737987] hover:text-[#20232B] dark:text-[#9AA3B2] dark:hover:text-white"
                    )}
                  >
                    {calendarMode === "completed" && (
                      <motion.span
                        layoutId="calendar-mode-pill"
                        transition={{
                          type: "spring",
                          stiffness: 450,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-full bg-white dark:bg-[#383F4E] shadow-xs"
                      />
                    )}
                    <CheckCircle2 className="relative z-10 h-3 w-3" />
                    <span className="relative z-10">Completed</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <Select
                    value={String(cursorDate.getMonth())}
                    onValueChange={(v) => {
                      setSelectedDay(null);
                      setCursorDate((d) => setMonth(d, Number(v)));
                    }}
                  >
                    <SelectTrigger className="h-7 w-[115px] text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MONTH_OPTIONS.map((name, idx) => (
                        <SelectItem key={name} value={String(idx)}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={String(cursorDate.getFullYear())}
                    onValueChange={(v) => {
                      setSelectedDay(null);
                      setCursorDate((d) => setYear(d, Number(v)));
                    }}
                  >
                    <SelectTrigger className="h-7 w-[82px] text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {yearOptions.map((y) => (
                        <SelectItem key={y} value={String(y)}>
                          {y}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-2">
                {DAYS_OF_WEEK.map((day) => (
                  <div
                    key={day}
                    className="rounded-xl border border-[#E4E2FF] bg-[#FBF2EC]/80 py-1.5 text-center text-[11px] font-semibold tracking-wider text-[#9E4F1E]"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-2">
                {days.map((day) => (
                  <DayTile
                    key={day.key}
                    day={day}
                    isSelected={selectedDay === day.key}
                    onHover={setHoveredDay}
                    onSelect={handleToggleSelect}
                  />
                ))}
              </div>

              {/* Legend & Monthly Done Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#737987]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#B55E27]" />
                    Scheduled
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
                    All done
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
                    Includes overdue
                  </span>
                </div>
                <span className="font-medium text-[#525866]">
                  {monthStats.done}/{monthStats.total} done in{" "}
                  {format(cursorDate, "MMMM")}
                  {monthStats.total > 0 ? ` (${monthStats.rate}%)` : ""}
                </span>
              </div>
            </motion.div>
          </motion.div>

          {/* Right: Animated Schedule / Deadlines Panel */}
          {moreView && (
            <motion.div
              className="w-full lg:w-[42%] flex-1 min-w-0"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.25 }}
            >
              <div className="flex w-full flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xl font-bold tracking-tight text-[#20232B]">
                      {calendarMode === "completed"
                        ? `Completed in ${format(cursorDate, "MMMM yyyy")}`
                        : `Schedule · ${format(cursorDate, "MMMM yyyy")}`}
                    </h3>
                    <p className="text-xs text-[#737987]">
                      {calendarMode === "completed"
                        ? `${monthStats.done} ${
                            monthStats.done === 1 ? "task" : "tasks"
                          } marked Done in ${format(cursorDate, "MMMM")}.`
                        : `${monthStats.done} of ${monthStats.total} done (${monthStats.rate}%) · Hover or click any date to focus.`}
                    </p>
                  </div>
                  {selectedDay && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs text-[#B55E27]"
                      onClick={() => setSelectedDay(null)}
                    >
                      Clear filter
                    </Button>
                  )}
                </div>

                <motion.div
                  className="flex h-[510px] flex-col items-stretch justify-start overflow-y-auto rounded-xl border border-[#EAECF0] bg-[#FAFBFC]"
                  layout
                >
                  {sortedTaskDays.length === 0 ? (
                    <div
                      data-kubai-trigger
                      className="flex h-full flex-col items-center justify-center p-8 text-center"
                    >
                      <LayeredCalendar
                        size={36}
                        className="h-9 w-9 text-[#B55E27] dark:text-[#E8A677] mb-2.5"
                      />
                      <p className="text-sm font-medium text-[#20232B]">
                        {calendarMode === "completed"
                          ? `No completed tasks in ${format(cursorDate, "MMMM yyyy")}`
                          : `No deadlines in ${format(cursorDate, "MMMM yyyy")}`}
                      </p>
                      <p className="mt-1 text-xs text-[#737987]">
                        {calendarMode === "completed"
                          ? "Tasks marked Done in this month will appear here."
                          : "Tasks with due dates in this month will appear here."}
                      </p>
                    </div>
                  ) : (
                    <AnimatePresence>
                      {sortedTaskDays.map((day) => {
                        const isHighlighted = activeFocusDay === day.key;
                        return (
                          <motion.div
                            key={day.key}
                            layout
                            className={cn(
                              "w-full border-b border-[#EAECF0] last:border-b-0 transition-colors",
                              isHighlighted
                                ? "bg-[#FBF2EC] border-l-2 border-l-[#B55E27]"
                                : "bg-white"
                            )}
                          >
                            {day.tasks.map((task, idx) => {
                              const overdue = isTaskOverdue(
                                task.dueDate,
                                task.status
                              );
                              const participantNames = [
                                task.assignee?.name,
                                ...task.collaborators.map((c) => c.user.name),
                              ].filter(Boolean) as string[];

                              return (
                                <motion.button
                                  type="button"
                                  key={task.id}
                                  onClick={() => onSelectTask(task.id)}
                                  className="w-full text-left border-b border-[#F1F3F7] p-3.5 last:border-b-0 hover:bg-[#F7F8FA] transition-colors block"
                                  initial={{ opacity: 0, y: 8 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -8 }}
                                  transition={{
                                    duration: 0.18,
                                    delay: idx * 0.03,
                                  }}
                                >
                                  <div className="mb-1.5 flex items-center justify-between gap-2">
                                    <span
                                      className={cn(
                                        "text-xs font-semibold",
                                        overdue
                                          ? "text-[#EF4444]"
                                          : isHighlighted
                                          ? "text-[#9E4F1E]"
                                          : "text-[#525866]"
                                      )}
                                    >
                                      {calendarMode === "completed"
                                        ? `Done ${format(day.date, "EEE, d MMM")}`
                                        : format(day.date, "EEE, d MMM")}
                                      {calendarMode === "due" && overdue
                                        ? " · Overdue"
                                        : ""}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <TaskStatusBadge status={task.status} />
                                      <PriorityBadge
                                        priority={task.priority}
                                        showLabel={false}
                                      />
                                    </div>
                                  </div>

                                  <div className="flex items-baseline gap-2 min-w-0">
                                    <span className="font-mono text-[11px] font-medium text-[#9CA3AF] shrink-0">
                                      {task.taskKey}
                                    </span>
                                    <h4 className="text-sm font-semibold text-[#20232B] truncate">
                                      {task.title}
                                    </h4>
                                  </div>

                                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#737987]">
                                    <span className="inline-flex items-center gap-1.5 truncate max-w-[60%]">
                                      <Users className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                                      <span className="truncate">
                                        {participantNames.length > 0
                                          ? participantNames.join(", ")
                                          : "Unassigned"}
                                      </span>
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 font-medium text-[#525866] shrink-0">
                                      <FolderKanban
                                        className="h-3.5 w-3.5"
                                        style={{ color: task.project.color }}
                                      />
                                      <span className="truncate max-w-[130px]">
                                        {task.project.name}
                                      </span>
                                    </span>
                                  </div>
                                </motion.button>
                              );
                            })}
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  )}
                </motion.div>
              </div>
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
