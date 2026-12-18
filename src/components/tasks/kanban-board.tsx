"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  DndContext,
  DragEndEvent,
  DragMoveEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  defaultDropAnimationSideEffects,
  useDroppable,
  useSensor,
  useSensors,
  type DropAnimation,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  defaultAnimateLayoutChanges,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  type AnimateLayoutChanges,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  GitBranch,
  GripVertical,
  Link2,
  ListTodo,
  MessageSquare,
  Paperclip,
  Plus,
  ShieldAlert,
} from "@/components/icons";
import { toast } from "sonner";
import type { Role, TaskStatus } from "@prisma/client";
import type { TaskListItem } from "@/types";
import { moveTaskKanbanAction } from "@/actions/tasks";
import {
  cn,
  formatCompactDate,
  getDisplayTaskProgress,
  isTaskOverdue,
  STATUS_CONFIG,
  validateTaskStatusTransition,
} from "@/lib/utils";
import { PriorityBadge } from "@/components/shared/badges";
import { UserAvatar } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ColumnMeta {
  id: TaskStatus;
  label: string;
  emptyLabel: string;
  icon: typeof ListTodo;
  iconColor: string;
  iconBg: string;
  railColor: string;
  cardStageClass: string;
  emptyTintClass: string;
}

const COLUMNS: ColumnMeta[] = [
  {
    id: "TODO",
    label: "To Do",
    emptyLabel: "No tasks queued",
    icon: ListTodo,
    iconColor: "text-slate-500 dark:text-slate-300",
    iconBg: "bg-slate-500/10 dark:bg-slate-400/12",
    railColor: "bg-slate-400/70",
    cardStageClass: "dm-stage-todo",
    emptyTintClass:
      "bg-gradient-to-b from-slate-500/[0.04] to-transparent dark:from-slate-400/[0.05] dark:to-transparent",
  },
  {
    id: "IN_PROGRESS",
    label: "In Progress",
    emptyLabel: "Nothing active yet",
    icon: Clock,
    iconColor: "text-blue-600 dark:text-blue-400",
    iconBg: "bg-blue-500/10 dark:bg-blue-400/14",
    railColor: "bg-blue-500/75",
    cardStageClass: "dm-stage-in-progress",
    emptyTintClass:
      "bg-gradient-to-b from-blue-500/[0.045] to-transparent dark:from-blue-500/[0.06] dark:to-transparent",
  },
  {
    id: "IN_REVIEW",
    label: "In Review / QA",
    emptyLabel: "Review queue clear",
    icon: Eye,
    iconColor: "text-amber-600 dark:text-amber-400",
    iconBg: "bg-amber-500/10 dark:bg-amber-400/14",
    railColor: "bg-amber-500/75",
    cardStageClass: "dm-stage-in-review",
    emptyTintClass:
      "bg-gradient-to-b from-amber-500/[0.045] to-transparent dark:from-amber-500/[0.06] dark:to-transparent",
  },
  {
    id: "DONE",
    label: "Done",
    emptyLabel: "Completed work lands here",
    icon: CheckCircle2,
    iconColor: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-500/10 dark:bg-emerald-400/14",
    railColor: "bg-emerald-500/75",
    cardStageClass: "dm-stage-done",
    emptyTintClass:
      "bg-gradient-to-b from-emerald-500/[0.045] to-transparent dark:from-emerald-500/[0.06] dark:to-transparent",
  },
];

const STAGE_CLASS_BY_STATUS: Record<TaskStatus, string> = {
  TODO: "dm-stage-todo",
  IN_PROGRESS: "dm-stage-in-progress",
  IN_REVIEW: "dm-stage-in-review",
  DONE: "dm-stage-done",
};

const DROP_ANIMATION: DropAnimation = {
  duration: 280,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: "0.35",
      },
    },
  }),
};

const animateLayoutChanges: AnimateLayoutChanges = (args) =>
  defaultAnimateLayoutChanges({ ...args, wasDragging: true });

function KanbanTaskCard({
  task,
  onSelect,
  onQuickMove,
  isOverlay = false,
  dragTilt = 0,
  justMoved = false,
}: {
  task: TaskListItem;
  onSelect: (id: string) => void;
  onQuickMove?: (task: TaskListItem, nextStatus: TaskStatus) => void;
  isOverlay?: boolean;
  dragTilt?: number;
  justMoved?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: "task", task, status: task.status },
    animateLayoutChanges,
    transition: {
      duration: 260,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    },
  });

  const style = isOverlay
    ? undefined
    : {
        transform: CSS.Translate.toString(transform),
        transition,
      };

  const overdue = isTaskOverdue(task.dueDate, task.status);
  const doneSubtasks = task.subtasks.filter((s) => s.status === "DONE").length;
  const totalSubtasks = task.subtasks.length;
  const colIdx = COLUMNS.findIndex((c) => c.id === task.status);
  const prevStatus = colIdx > 0 ? COLUMNS[colIdx - 1] : null;
  const nextStatus =
    colIdx >= 0 && colIdx < COLUMNS.length - 1 ? COLUMNS[colIdx + 1] : null;

  // Smooth carved recessed landing slot while dragging (no harsh dashed box)
  if (isDragging && !isOverlay) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="rounded-[22px] border border-[#EAECF0]/80 dark:border-white/[0.06] bg-[#F3F4F6]/60 dark:bg-white/[0.025] p-4 min-h-[112px] shadow-[inset_0_2px_10px_rgba(0,0,0,0.06)] dark:shadow-[inset_0_2px_10px_rgba(0,0,0,0.55)] transition-all duration-200"
      >
        <div className="opacity-0 pointer-events-none select-none">
          <p className="text-[13px] font-medium">{task.title}</p>
          <div className="h-8" />
        </div>
      </div>
    );
  }

  const cardBody = (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      {...(isOverlay ? {} : attributes)}
      {...(isOverlay ? {} : listeners)}
      onClick={() => {
        if (!isDragging && !isOverlay) onSelect(task.id);
      }}
      className={cn(
        STAGE_CLASS_BY_STATUS[task.status],
        "group relative rounded-[22px] border p-4 shadow-subtle transition-[box-shadow,border-color,background] duration-250 select-none touch-none",
        isOverlay
          ? "cursor-grabbing shadow-[0_30px_65px_-14px_rgba(0,0,0,0.88),0_0_0_1px_rgba(255,255,255,0.14)]"
          : "cursor-grab active:cursor-grabbing hover:shadow-card",
        justMoved &&
          "ring-2 ring-[#B55E27]/45 dark:ring-[#E29763]/55 border-[#B55E27]/60 dark:border-[#E29763]/60"
      )}
    >
      {/* Top Meta Row with Grab Handle */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="inline-flex h-5 w-5 -ml-1 items-center justify-center rounded text-[#9CA3AF] group-hover:bg-[#F3F4F6] group-hover:text-[#525866] transition-colors"
            title="Grab and drag to move"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: task.project.color }}
          />
          <span className="font-mono text-[11px] font-medium text-[#737987]">
            {task.taskKey}
          </span>
        </div>
        <PriorityBadge priority={task.priority} showLabel={false} />
      </div>

      {/* Title */}
      <p className="text-[13px] font-medium leading-snug text-[#20232B] line-clamp-2 group-hover:text-[#9E4F1E] transition-colors">
        {task.title}
      </p>

      {/* Completed By Accountability Badge */}
      {task.status === "DONE" && task.completedBy && (
        <div
          className="mt-2"
          title={`Marked Done by ${task.completedBy.name}${
            task.completedAt ? ` · ${formatCompactDate(task.completedAt)}` : ""
          }`}
        >
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
            <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
            Done by {task.completedBy.name.split(" ")[0]}
          </span>
        </div>
      )}

      {/* QA Bypass Audit Flag */}
      {task.qaBypassed && task.status === "DONE" && (
        <div
          className="mt-2"
          title={`${task.qaBypassReason || "Marked Done without QA / Testing"}${
            task.qaBypassedBy ? ` by ${task.qaBypassedBy.name}` : ""
          }`}
        >
          <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
            <ShieldAlert className="h-3 w-3 shrink-0 text-red-600" />
            Force-Closed · No QA
          </span>
        </div>
      )}

      {/* Active Blocker Indicator (Modern Agile visibility) */}
      {task.status !== "DONE" &&
        task.dependencies.some((d) => d.dependsOn.status !== "DONE") && (() => {
          const openBlockers = task.dependencies.filter(
            (d) => d.dependsOn.status !== "DONE"
          );
          const tooltip = openBlockers
            .map((d) => `${d.dependsOn.taskKey}: ${d.dependsOn.title}`)
            .join("\n");
          return (
            <div className="mt-2" title={`Blocked by:\n${tooltip}`}>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
                {openBlockers.length === 1
                  ? `Blocked by ${openBlockers[0].dependsOn.taskKey}`
                  : `Blocked (${openBlockers.length})`}
              </span>
            </div>
          );
        })()}

      {/* Tags */}
      {task.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.tags.slice(0, 3).map(({ tag }) => (
            <span
              key={tag.id}
              className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-1.5 py-0.5 text-[10px] font-medium text-[#525866]"
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: tag.color }}
              />
              {tag.name}
            </span>
          ))}
        </div>
      )}

      {/* Subtask Progress */}
      {totalSubtasks > 0 && (
        <div className="mt-2.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#737987]">
            <span className="inline-flex items-center gap-1">
              <GitBranch className="h-3 w-3" />
              {doneSubtasks}/{totalSubtasks} subtasks
            </span>
            <span className="font-medium text-[#20232B]">
              {getDisplayTaskProgress(task)}%
            </span>
          </div>
          <Progress
            value={getDisplayTaskProgress(task)}
            className="h-1"
          />
        </div>
      )}

      {/* Footer */}
      <div className="mt-3 pt-2.5 border-t border-[#F1F3F7] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-[11px] text-[#737987]">
          {task.dueDate && (
            <span
              className={cn(
                "inline-flex items-center gap-1 font-medium",
                overdue ? "text-[#EF4444]" : "text-[#737987]"
              )}
            >
              <Calendar className="h-3 w-3" />
              {formatCompactDate(task.dueDate)}
            </span>
          )}
          {task._count.comments > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="h-3 w-3" />
              {task._count.comments}
            </span>
          )}
          {task._count.attachments > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <Paperclip className="h-3 w-3" />
              {task._count.attachments}
            </span>
          )}
          {Boolean(task._count.links && task._count.links > 0) && (
            <span className="inline-flex items-center gap-0.5">
              <Link2 className="h-3 w-3" />
              {task._count.links}
            </span>
          )}
        </div>

        {/* Assignee & Collaborators Stack + Hover Quick-Move Stage Pills */}
        <div className="flex items-center gap-1.5">
          {!isOverlay && onQuickMove && (
            <div
              className="flex items-center gap-1 opacity-0 transition-all duration-150 group-hover:opacity-100"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {prevStatus && (
                <button
                  type="button"
                  onClick={() => onQuickMove(task, prevStatus.id)}
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-[#EAECF0] dark:border-white/[0.09] bg-[#F7F8FA] dark:bg-white/[0.05] text-[#737987] hover:border-[#B55E27]/50 dark:hover:border-[#E29763]/45 hover:bg-[#FBF2EC] dark:hover:bg-[#E29763]/15 hover:text-[#9E4F1E] dark:hover:text-[#F0B489] transition-all active:scale-90"
                  title={`Move back to ${prevStatus.label}`}
                  aria-label={`Move back to ${prevStatus.label}`}
                >
                  <ArrowLeft className="h-3 w-3" />
                </button>
              )}
              {nextStatus && (
                <button
                  type="button"
                  onClick={() => onQuickMove(task, nextStatus.id)}
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-[#EAECF0] dark:border-white/[0.09] bg-[#F7F8FA] dark:bg-white/[0.05] text-[#737987] hover:border-[#B55E27]/50 dark:hover:border-[#E29763]/45 hover:bg-[#FBF2EC] dark:hover:bg-[#E29763]/15 hover:text-[#9E4F1E] dark:hover:text-[#F0B489] transition-all active:scale-90"
                  title={`Advance to ${nextStatus.label}`}
                  aria-label={`Advance to ${nextStatus.label}`}
                >
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          <div className="flex items-center -space-x-1.5">
            {task.assignee && (
              <UserAvatar
                name={task.assignee.name}
                avatarUrl={task.assignee.avatarUrl}
                size="xs"
                className="ring-2 ring-white"
              />
            )}
            {task.collaborators.slice(0, 2).map(({ user }) => (
              <UserAvatar
                key={user.id}
                name={user.name}
                avatarUrl={user.avatarUrl}
                size="xs"
                className="ring-2 ring-white"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  if (isOverlay) {
    return (
      <motion.div
        initial={{ scale: 1, rotate: 0 }}
        animate={{ scale: 1.03, rotate: dragTilt }}
        transition={{ type: "spring", stiffness: 420, damping: 28 }}
        className="will-change-transform"
      >
        {cardBody}
      </motion.div>
    );
  }

  return cardBody;
}

type DoneWindow = "7d" | "30d" | "all";
const DONE_PAGE_SIZE = 10;

function getTaskCompletedMs(task: TaskListItem): number {
  const raw = task.completedAt || task.dueDate;
  if (!raw) return Date.now();
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : Date.now();
}

function KanbanColumn({
  column,
  tasks,
  totalBoardTasks,
  isTargetLane,
  isAnyDragging,
  justMovedId,
  onSelectTask,
  onQuickAdd,
  onQuickMove,
  canCreate,
}: {
  column: ColumnMeta;
  tasks: TaskListItem[];
  totalBoardTasks: number;
  isTargetLane: boolean;
  isAnyDragging: boolean;
  justMovedId: string | null;
  onSelectTask: (id: string) => void;
  onQuickAdd: (status: TaskStatus) => void;
  onQuickMove: (task: TaskListItem, nextStatus: TaskStatus) => void;
  canCreate: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: "column", status: column.id },
  });

  const isDoneCol = column.id === "DONE";
  const [doneWindow, setDoneWindow] = useState<DoneWindow>("7d");
  const [doneVisibleLimit, setDoneVisibleLimit] = useState(DONE_PAGE_SIZE);

  useEffect(() => {
    if (!isDoneCol) return;
    try {
      const saved = window.localStorage.getItem("taskquay:done-window");
      if (saved === "7d" || saved === "30d" || saved === "all") {
        setDoneWindow(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, [isDoneCol]);

  const handleDoneWindowChange = (next: DoneWindow) => {
    setDoneWindow(next);
    setDoneVisibleLimit(DONE_PAGE_SIZE);
    try {
      window.localStorage.setItem("taskquay:done-window", next);
    } catch {
      // ignore storage errors
    }
  };

  const { displayedTasks, windowMatchedCount, hiddenOlderCount, remainingInWindow } =
    useMemo(() => {
      if (!isDoneCol) {
        return {
          displayedTasks: tasks,
          windowMatchedCount: tasks.length,
          hiddenOlderCount: 0,
          remainingInWindow: 0,
        };
      }

      // Sort Done tickets most recently completed first
      const sorted = [...tasks].sort(
        (a, b) => getTaskCompletedMs(b) - getTaskCompletedMs(a)
      );

      const cutoffMs =
        doneWindow === "7d"
          ? Date.now() - 7 * 24 * 60 * 60 * 1000
          : doneWindow === "30d"
          ? Date.now() - 30 * 24 * 60 * 60 * 1000
          : 0;

      const withinWindow =
        cutoffMs > 0
          ? sorted.filter(
              (t) =>
                !t.completedAt ||
                t.id === justMovedId ||
                getTaskCompletedMs(t) >= cutoffMs
            )
          : sorted;

      const sliced = withinWindow.slice(0, doneVisibleLimit);
      return {
        displayedTasks: sliced,
        windowMatchedCount: withinWindow.length,
        hiddenOlderCount: Math.max(0, sorted.length - withinWindow.length),
        remainingInWindow: Math.max(0, withinWindow.length - sliced.length),
      };
    }, [isDoneCol, tasks, doneWindow, doneVisibleLimit, justMovedId]);

  const activeDrop = isOver || isTargetLane;
  const StageIcon = column.icon;
  const sharePct =
    totalBoardTasks > 0 ? Math.round((tasks.length / totalBoardTasks) * 100) : 0;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "group/lane flex flex-col rounded-[28px] p-1.5 min-h-[440px] transition-all duration-250",
        activeDrop
          ? "bg-gradient-to-b from-black/[0.025] via-transparent to-transparent dark:from-white/[0.03] dark:via-transparent dark:to-transparent"
          : isAnyDragging
          ? "bg-transparent opacity-75"
          : "bg-transparent"
      )}
    >
      {/* Floating Capsule Stage Header */}
      <div
        data-kubai-trigger
        className={cn(
          column.cardStageClass,
          "flex items-center justify-between gap-2 rounded-full border px-2.5 py-2 shadow-subtle transition-all duration-200",
          activeDrop && "scale-[1.02] shadow-card"
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-transform duration-200",
              column.iconBg,
              activeDrop && "scale-110"
            )}
          >
            <StageIcon
              hover={activeDrop}
              className={cn("h-3.5 w-3.5", column.iconColor)}
            />
          </span>
          <h3 className="truncate text-[13px] font-semibold text-[#20232B]">
            {column.label}
          </h3>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors duration-200",
              activeDrop
                ? "bg-[#FBF2EC] text-[#9E4F1E] dark:bg-[#E29763]/20 dark:text-[#F0B489]"
                : "bg-[#F3F4F6] dark:bg-white/[0.06] text-[#737987]"
            )}
            title={
              isDoneCol && hiddenOlderCount > 0
                ? `${windowMatchedCount} shown in ${doneWindow} window · ${tasks.length} total completed`
                : undefined
            }
          >
            {isDoneCol && hiddenOlderCount > 0
              ? `${windowMatchedCount}/${tasks.length}`
              : tasks.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isDoneCol && tasks.length > 0 && (
            <div
              className="inline-flex items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-0.5 text-[10px] font-medium dark:border-white/[0.08] dark:bg-white/[0.04]"
              role="group"
              aria-label="Completed tickets time range"
            >
              {(["7d", "30d", "all"] as const).map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => handleDoneWindowChange(win)}
                  className={cn(
                    "rounded-full px-1.5 py-0.5 transition-colors",
                    doneWindow === win
                      ? "bg-white text-emerald-700 shadow-xs dark:bg-emerald-500/20 dark:text-emerald-300"
                      : "text-[#737987] hover:text-[#20232B] dark:text-[#8E95A4] dark:hover:text-white"
                  )}
                >
                  {win === "all" ? "All" : win}
                </button>
              ))}
            </div>
          )}

          {canCreate && (
            <button
              type="button"
              onClick={() => onQuickAdd(column.id)}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#737987] hover:bg-[#F3F4F6] dark:hover:bg-white/[0.08] hover:text-[#20232B] transition-colors"
              title={`Add task to ${column.label}`}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Subtle Stage Proportion Hairline Rail */}
      <div className="mx-4 mt-2.5 mb-2 h-[2px] overflow-hidden rounded-full bg-[#EAECF0]/80 dark:bg-white/[0.06]">
        <motion.div
          className={cn("h-full rounded-full", column.railColor)}
          initial={false}
          animate={{ width: `${activeDrop && sharePct === 0 ? 100 : sharePct}%` }}
          transition={{ type: "spring", stiffness: 320, damping: 30 }}
        />
      </div>

      {/* Open-Air Cards Stage */}
      <SortableContext
        items={displayedTasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex-1 px-0.5 py-1.5 space-y-3">
          {displayedTasks.length === 0 ? (
            <div
              className={cn(
                "flex min-h-[180px] flex-col items-center justify-center rounded-[24px] px-4 py-8 text-center transition-all duration-200",
                activeDrop
                  ? "bg-black/[0.03] dark:bg-white/[0.045] scale-[1.01]"
                  : column.emptyTintClass
              )}
            >
              <div
                className={cn(
                  "mb-2.5 flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200",
                  activeDrop
                    ? "scale-110 bg-[#B55E27]/15 dark:bg-[#E29763]/20 text-[#B55E27] dark:text-[#F0B489]"
                    : cn(column.iconBg, column.iconColor, "opacity-60")
                )}
              >
                <StageIcon hover={activeDrop} className="h-4 w-4" />
              </div>
              <p
                className={cn(
                  "text-[12px] transition-colors",
                  activeDrop
                    ? "font-medium text-[#9E4F1E] dark:text-[#F0B489]"
                    : "text-[#8B919E]/80"
                )}
              >
                {activeDrop
                  ? `Drop into ${column.label}`
                  : isDoneCol && hiddenOlderCount > 0
                  ? `No tasks completed in the last ${doneWindow === "7d" ? "7 days" : "30 days"}`
                  : column.emptyLabel}
              </p>
              {isDoneCol && hiddenOlderCount > 0 && !activeDrop && (
                <button
                  type="button"
                  onClick={() =>
                    handleDoneWindowChange(doneWindow === "7d" ? "30d" : "all")
                  }
                  className="mt-3 inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white px-3 py-1 text-[11px] font-medium text-[#525866] hover:border-emerald-300 hover:text-emerald-700 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#CBD5E1] dark:hover:border-emerald-500/40 dark:hover:text-emerald-300 transition-colors"
                >
                  Show {hiddenOlderCount} older completed
                </button>
              )}
              {canCreate && !activeDrop && !(isDoneCol && hiddenOlderCount > 0) && (
                <button
                  type="button"
                  onClick={() => onQuickAdd(column.id)}
                  className="mt-3 inline-flex items-center gap-1 rounded-full border border-transparent px-3 py-1 text-[11px] font-medium text-[#737987] opacity-0 group-hover/lane:opacity-100 hover:border-[#EAECF0] dark:hover:border-white/[0.09] hover:bg-white dark:hover:bg-white/[0.05] hover:text-[#20232B] transition-all"
                >
                  <Plus className="h-3 w-3" />
                  Add task
                </button>
              )}
            </div>
          ) : (
            <>
              {displayedTasks.map((task) => (
                <KanbanTaskCard
                  key={task.id}
                  task={task}
                  onSelect={onSelectTask}
                  onQuickMove={onQuickMove}
                  justMoved={justMovedId === task.id}
                />
              ))}

              {isDoneCol && (remainingInWindow > 0 || hiddenOlderCount > 0) && (
                <div className="flex flex-col items-center gap-1.5 pt-1">
                  {remainingInWindow > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDoneVisibleLimit((prev) => prev + DONE_PAGE_SIZE)
                      }
                      className="w-full rounded-full border border-[#EAECF0] bg-white/80 py-1.5 text-[11.5px] font-medium text-[#525866] transition-colors hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-700 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#B4BAC6] dark:hover:border-emerald-500/35 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300"
                    >
                      Show more ({remainingInWindow} more)
                    </button>
                  )}
                  {remainingInWindow === 0 && hiddenOlderCount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleDoneWindowChange("all")}
                      className="w-full rounded-full border border-dashed border-[#D5D9E2] py-1.5 text-[11px] font-medium text-[#737987] transition-colors hover:border-emerald-400 hover:text-emerald-700 dark:border-white/[0.1] dark:text-[#8E95A4] dark:hover:border-emerald-500/40 dark:hover:text-emerald-300"
                    >
                      Show {hiddenOlderCount} older completed ticket
                      {hiddenOlderCount === 1 ? "" : "s"}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </SortableContext>
    </div>
  );
}

export function KanbanBoard({
  tasks,
  onTasksChange,
  onSelectTask,
  onQuickAdd,
  canCreate,
  currentUserId,
  currentUserRole = "EMPLOYEE",
  canManageProject = false,
}: {
  tasks: TaskListItem[];
  onTasksChange: (next: TaskListItem[]) => void;
  onSelectTask: (id: string) => void;
  onQuickAdd: (status: TaskStatus) => void;
  canCreate: boolean;
  currentUserId?: string;
  currentUserRole?: Role;
  canManageProject?: boolean;
}) {
  const router = useRouter();
  const [activeTask, setActiveTask] = useState<TaskListItem | null>(null);
  const [overColumnId, setOverColumnId] = useState<TaskStatus | null>(null);
  const [dragTilt, setDragTilt] = useState(0);
  const [justMovedId, setJustMovedId] = useState<string | null>(null);
  const lastDeltaXRef = useRef(0);
  const moveFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pendingBlockedMove, setPendingBlockedMove] = useState<{
    task: TaskListItem;
    targetStatus: TaskStatus;
    newPosition: number;
    openBlockers: { taskKey: string; title: string }[];
    optimisticTasks: TaskListItem[];
    previousTasks: TaskListItem[];
  } | null>(null);
  const [confirmingMove, setConfirmingMove] = useState(false);
  const initialStatusRef = useRef<TaskStatus | null>(null);
  const snapshotRef = useRef<TaskListItem[]>(tasks);

  const flashMovedCard = useCallback((id: string) => {
    setJustMovedId(id);
    if (moveFlashTimerRef.current) clearTimeout(moveFlashTimerRef.current);
    moveFlashTimerRef.current = setTimeout(() => {
      setJustMovedId((cur) => (cur === id ? null : cur));
    }, 650);
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const resolveStatus = (overId: string): TaskStatus | null => {
    if (COLUMNS.some((c) => c.id === overId)) {
      return overId as TaskStatus;
    }
    const overTask = tasks.find((t) => t.id === overId);
    return overTask ? overTask.status : null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const found = tasks.find((t) => t.id === event.active.id);
    if (found) {
      setActiveTask(found);
      setOverColumnId(found.status);
      setDragTilt(0);
      lastDeltaXRef.current = 0;
      initialStatusRef.current = found.status;
      snapshotRef.current = tasks;
    }
  };

  const handleDragMove = (event: DragMoveEvent) => {
    const vx = event.delta.x - lastDeltaXRef.current;
    lastDeltaXRef.current = event.delta.x;
    const clamped = Math.max(-3.5, Math.min(3.5, vx * 0.28));
    setDragTilt((prev) => +(prev * 0.65 + clamped * 0.35).toFixed(2));
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) {
      setOverColumnId(null);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    const targetStatus = resolveStatus(overId);
    if (targetStatus) {
      setOverColumnId(targetStatus);
    }
    if (activeId === overId) return;

    const currentTask = tasks.find((t) => t.id === activeId);
    if (!currentTask || !targetStatus) return;

    if (currentTask.status !== targetStatus) {
      const updated = tasks.map((t) =>
        t.id === activeId
          ? {
              ...t,
              status: targetStatus,
              progress: getDisplayTaskProgress({ ...t, status: targetStatus }),
            }
          : t
      );
      onTasksChange(updated);
    } else {
      const oldIndex = tasks.findIndex((t) => t.id === activeId);
      const newIndex = tasks.findIndex((t) => t.id === overId);
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        onTasksChange(arrayMove(tasks, oldIndex, newIndex));
      }
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    const draggedId = String(active.id);
    const currentTask = tasks.find((t) => t.id === draggedId);
    const startStatus = initialStatusRef.current;

    setActiveTask(null);
    setOverColumnId(null);
    setDragTilt(0);
    initialStatusRef.current = null;

    if (!over || !currentTask) {
      onTasksChange(snapshotRef.current);
      return;
    }

    const overId = String(over.id);
    const targetStatus = resolveStatus(overId) || currentTask.status;

    const columnTasks = tasks.filter((t) => t.status === targetStatus);
    const newPosition = Math.max(
      0,
      columnTasks.findIndex((t) => t.id === draggedId)
    );

    if (startStatus === targetStatus && draggedId === overId) {
      return;
    }

    const openBlockers = currentTask.dependencies
      .filter((d) => d.dependsOn.status !== "DONE")
      .map((d) => ({
        taskKey: d.dependsOn.taskKey,
        title: d.dependsOn.title,
      }));
    const openBlockerKeys = openBlockers.map((b) => b.taskKey);
    const isProjectManager =
      canManageProject ||
      (Boolean(currentUserId) &&
        currentTask.project.managerId === currentUserId);
    const isAdminOrManager =
      currentUserRole === "ADMIN" ||
      currentUserRole === "MANAGER" ||
      isProjectManager;

    if (startStatus && startStatus !== targetStatus) {
      const incompleteSubtasks = currentTask.subtasks.filter(
        (s) => s.status !== "DONE"
      ).length;

      // Validate all non-blocker rules first (unassigned, start before done, subtasks, etc.)
      const baseError = validateTaskStatusTransition({
        currentStatus: startStatus,
        nextStatus: targetStatus,
        isSubtask: Boolean(currentTask.parentId),
        totalSubtasks: currentTask.subtasks.length,
        incompleteSubtasks,
        canMarkComplete: true,
        hasAssignee: Boolean(currentTask.assignee),
        incompleteBlockers: isAdminOrManager ? [] : openBlockerKeys,
      });
      if (baseError) {
        onTasksChange(snapshotRef.current);
        toast.error(baseError);
        return;
      }

      // Ask for explicit confirmation warning whenever moving a blocked ticket to a new status
      if (openBlockers.length > 0 && targetStatus !== "TODO") {
        const optimisticSnapshot = tasks;
        onTasksChange(snapshotRef.current);
        setPendingBlockedMove({
          task: currentTask,
          targetStatus,
          newPosition,
          openBlockers,
          optimisticTasks: optimisticSnapshot,
          previousTasks: snapshotRef.current,
        });
        return;
      }
    }

    const res = await moveTaskKanbanAction(
      draggedId,
      targetStatus,
      newPosition
    );
    if (res.error) {
      onTasksChange(snapshotRef.current);
      toast.error(res.error);
      return;
    }

    if (startStatus !== targetStatus) {
      flashMovedCard(draggedId);
      toast.success(
        `${currentTask.taskKey} moved to ${STATUS_CONFIG[targetStatus].label}`
      );
    }
    router.refresh();
  };

  const handleQuickMove = async (
    task: TaskListItem,
    targetStatus: TaskStatus
  ) => {
    if (task.status === targetStatus) return;
    const previousTasks = tasks;

    const openBlockers = task.dependencies
      .filter((d) => d.dependsOn.status !== "DONE")
      .map((d) => ({
        taskKey: d.dependsOn.taskKey,
        title: d.dependsOn.title,
      }));
    const openBlockerKeys = openBlockers.map((b) => b.taskKey);
    const isProjectManager =
      canManageProject ||
      (Boolean(currentUserId) && task.project.managerId === currentUserId);
    const isAdminOrManager =
      currentUserRole === "ADMIN" ||
      currentUserRole === "MANAGER" ||
      isProjectManager;
    const incompleteSubtasks = task.subtasks.filter(
      (s) => s.status !== "DONE"
    ).length;

    const baseError = validateTaskStatusTransition({
      currentStatus: task.status,
      nextStatus: targetStatus,
      isSubtask: Boolean(task.parentId),
      totalSubtasks: task.subtasks.length,
      incompleteSubtasks,
      canMarkComplete: true,
      hasAssignee: Boolean(task.assignee),
      incompleteBlockers: isAdminOrManager ? [] : openBlockerKeys,
    });
    if (baseError) {
      toast.error(baseError);
      return;
    }

    const optimisticTasks = tasks.map((t) =>
      t.id === task.id
        ? {
            ...t,
            status: targetStatus,
            progress: getDisplayTaskProgress({ ...t, status: targetStatus }),
          }
        : t
    );

    if (openBlockers.length > 0 && targetStatus !== "TODO") {
      setPendingBlockedMove({
        task,
        targetStatus,
        newPosition: 0,
        openBlockers,
        optimisticTasks,
        previousTasks,
      });
      return;
    }

    onTasksChange(optimisticTasks);
    flashMovedCard(task.id);

    const res = await moveTaskKanbanAction(
      task.id,
      targetStatus,
      0,
      isAdminOrManager
    );
    if (res.error) {
      onTasksChange(previousTasks);
      toast.error(res.error);
      return;
    }

    toast.success(
      `${task.taskKey} moved to ${STATUS_CONFIG[targetStatus].label}`
    );
    router.refresh();
  };

  const handleConfirmBlockedMove = async () => {
    if (!pendingBlockedMove) return;
    const { task, targetStatus, newPosition, optimisticTasks, previousTasks } =
      pendingBlockedMove;
    setConfirmingMove(true);
    onTasksChange(optimisticTasks);

    const isProjectManager =
      canManageProject ||
      (Boolean(currentUserId) && task.project.managerId === currentUserId);
    const isAdminOrManager =
      currentUserRole === "ADMIN" ||
      currentUserRole === "MANAGER" ||
      isProjectManager;
    const res = await moveTaskKanbanAction(
      task.id,
      targetStatus,
      newPosition,
      isAdminOrManager
    );
    setConfirmingMove(false);
    setPendingBlockedMove(null);

    if (res.error) {
      onTasksChange(previousTasks);
      toast.error(res.error);
      return;
    }

    toast.warning(
      `${task.taskKey} moved to ${STATUS_CONFIG[targetStatus].label} with active blockers.`
    );
    router.refresh();
  };

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragMove={handleDragMove}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={() => {
          setActiveTask(null);
          setOverColumnId(null);
          setDragTilt(0);
          initialStatusRef.current = null;
          onTasksChange(snapshotRef.current);
        }}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-start">
          {COLUMNS.map((col) => (
            <KanbanColumn
              key={col.id}
              column={col}
              tasks={tasks.filter((t) => t.status === col.id)}
              totalBoardTasks={tasks.length}
              isTargetLane={activeTask !== null && overColumnId === col.id}
              isAnyDragging={activeTask !== null}
              justMovedId={justMovedId}
              onSelectTask={onSelectTask}
              onQuickAdd={onQuickAdd}
              onQuickMove={handleQuickMove}
              canCreate={canCreate}
            />
          ))}
        </div>

        <DragOverlay dropAnimation={DROP_ANIMATION}>
          {activeTask ? (
            <KanbanTaskCard
              task={{
                ...activeTask,
                status: overColumnId || activeTask.status,
              }}
              onSelect={() => {}}
              isOverlay
              dragTilt={dragTilt}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Blocked Ticket Warning Confirmation Dialog */}
      <Dialog
        open={!!pendingBlockedMove}
        onOpenChange={(open) => {
          if (!open) setPendingBlockedMove(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-800">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
              Task Has Unfinished Blockers
            </DialogTitle>
            <DialogDescription>
              <strong className="text-[#20232B]">
                {pendingBlockedMove?.task.taskKey}
              </strong>{" "}
              is currently blocked by unfinished prerequisite task(s). Are you
              sure you want to move it to{" "}
              <strong className="text-[#20232B]">
                {pendingBlockedMove
                  ? STATUS_CONFIG[pendingBlockedMove.targetStatus].label
                  : ""}
              </strong>
              ?
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border border-amber-200 bg-amber-50/80 p-3 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Blocking Tasks
            </p>
            {pendingBlockedMove?.openBlockers.map((b) => (
              <div
                key={b.taskKey}
                className="flex items-center gap-2 text-xs text-amber-950"
              >
                <span className="font-mono font-semibold shrink-0">
                  {b.taskKey}
                </span>
                <span className="truncate">{b.title}</span>
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={confirmingMove}
              onClick={() => setPendingBlockedMove(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={confirmingMove}
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={handleConfirmBlockedMove}
            >
              Move Anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
