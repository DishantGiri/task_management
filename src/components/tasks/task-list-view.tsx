"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  GitBranch,
  LayeredListChecks,
  Link2,
  MessageSquare,
  Paperclip,
  ShieldAlert,
} from "@/components/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { toast } from "sonner";
import type { TaskStatus } from "@prisma/client";
import type { TaskListItem } from "@/types";
import { updateTaskAction } from "@/actions/tasks";
import {
  cn,
  formatCompactDate,
  getDisplayTaskProgress,
  getStatusProgressScore,
  isTaskOverdue,
} from "@/lib/utils";
import { PriorityBadge } from "@/components/shared/badges";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { UserAvatar } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PAGE_SIZE = 15;

export function TaskListView({
  tasks,
  onSelectTask,
  onTasksChange,
  showProjectColumn = true,
}: {
  tasks: TaskListItem[];
  onSelectTask: (id: string) => void;
  onTasksChange: (next: TaskListItem[]) => void;
  showProjectColumn?: boolean;
}) {
  const router = useRouter();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    // Expand first task that has subtasks so nested subtasks are immediately discoverable
    const firstWithSubs = tasks.find((t) => t.subtasks.length > 0);
    return firstWithSubs ? new Set([firstWithSubs.id]) : new Set();
  });
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(tasks.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedTasks = tasks.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleStatusChange = async (
    taskId: string,
    status: TaskStatus,
    isSubtask = false,
    parentId?: string
  ) => {
    const previous = tasks;
    const nextProgress =
      status === "DONE"
        ? 100
        : status === "IN_REVIEW"
        ? 75
        : status === "IN_PROGRESS"
        ? 40
        : 0;

    if (!isSubtask) {
      onTasksChange(
        tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status,
                progress: getDisplayTaskProgress({ ...t, status }),
              }
            : t
        )
      );
    } else if (parentId) {
      onTasksChange(
        tasks.map((t) => {
          if (t.id !== parentId) return t;
          const updatedSubs = t.subtasks.map((s) =>
            s.id === taskId ? { ...s, status, progress: nextProgress } : s
          );
          const doneCount = updatedSubs.filter((s) => s.status === "DONE").length;
          const rawAvg =
            doneCount === updatedSubs.length
              ? 100
              : Math.round(
                  updatedSubs.reduce(
                    (acc, s) =>
                      acc +
                      (s.status === "DONE"
                        ? 100
                        : s.status === "IN_REVIEW"
                        ? 75
                        : s.status === "IN_PROGRESS"
                        ? 40
                        : 0),
                    0
                  ) / updatedSubs.length
                );
          return {
            ...t,
            subtasks: updatedSubs,
            progress: t.status === "DONE" ? 100 : Math.min(rawAvg, 90),
          };
        })
      );
    }

    const res = await updateTaskAction({ id: taskId, status });
    if (res.error) {
      onTasksChange(previous);
      toast.error(res.error);
      return;
    }
    router.refresh();
  };

  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={
          <LayeredListChecks
            size={30}
            className="h-7 w-7 text-[#B55E27] dark:text-[#E8A677]"
          />
        }
        title="No tasks found"
        description="Try adjusting your filters or create a new task."
      />
    );
  }

  return (
    <div className="w-full max-w-full rounded-lg border border-[#EAECF0] bg-white shadow-subtle overflow-hidden">
      <div className="w-full overflow-x-auto overflow-y-auto max-h-[calc(100vh-280px)] min-h-[320px]">
        <table className="w-full text-left border-collapse min-w-[960px]">
          <thead className="sticky top-0 z-10 bg-[#F7F8FA] shadow-[inset_0_-1px_0_#EAECF0]">
            <tr className="text-[11px] font-semibold uppercase tracking-wider text-[#737987]">
              <th className="py-2.5 pl-4 pr-3 min-w-[260px] max-w-[340px]">Task</th>
              {showProjectColumn && (
                <th className="py-2.5 px-3 whitespace-nowrap">Project</th>
              )}
              <th className="py-2.5 px-3 whitespace-nowrap">Assignee</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Priority</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Due Date</th>
              <th className="py-2.5 pl-3 pr-4 w-[140px] whitespace-nowrap">Progress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECF0] text-[13px]">
            {paginatedTasks.map((task) => {
              const hasSubtasks = task.subtasks.length > 0;
              const isExpanded = expandedIds.has(task.id);
              const doneSubs = task.subtasks.filter(
                (s) => s.status === "DONE"
              ).length;
              const overdue = isTaskOverdue(task.dueDate, task.status);

              return (
                <Fragment key={task.id}>
                  <tr className="group hover:bg-[#F7F8FA]/80 transition-colors">
                    {/* Task Title & Expand Toggle */}
                    <td className="py-2.5 pl-4 pr-3">
                      <div className="flex items-center gap-2">
                        {hasSubtasks ? (
                          <button
                            type="button"
                            onClick={() => toggleExpand(task.id)}
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-[#EAECF0] text-[#737987]"
                            aria-label={
                              isExpanded ? "Collapse subtasks" : "Expand subtasks"
                            }
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </button>
                        ) : (
                          <span className="w-5 shrink-0" />
                        )}

                        <button
                          type="button"
                          onClick={() => onSelectTask(task.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#9CA3AF] shrink-0">
                              {task.taskKey}
                            </span>
                            <span
                              className={cn(
                                "truncate font-medium group-hover:text-[#9E4F1E] transition-colors",
                                task.status === "DONE"
                                  ? "line-through text-[#9CA3AF]"
                                  : "text-[#20232B]"
                              )}
                            >
                              {task.title}
                            </span>
                            {task.qaBypassed && task.status === "DONE" && (
                              <span
                                title={`${
                                  task.qaBypassReason ||
                                  "Forcefully marked Done without QA / Testing"
                                }${
                                  task.qaBypassedBy
                                    ? ` by ${task.qaBypassedBy.name}`
                                    : ""
                                }`}
                                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700"
                              >
                                <ShieldAlert className="h-3 w-3 shrink-0 text-red-600" />
                                No QA
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2.5 text-[11px] text-[#9CA3AF]">
                            {hasSubtasks && (
                              <span className="inline-flex items-center gap-1 text-[#737987]">
                                <GitBranch className="h-3 w-3" />
                                {doneSubs}/{task.subtasks.length}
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
                        </button>
                      </div>
                    </td>

                    {/* Project */}
                    {showProjectColumn && (
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-1.5 text-xs text-[#525866] whitespace-nowrap">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: task.project.color }}
                          />
                          {task.project.name}
                        </span>
                      </td>
                    )}

                    {/* Assignee */}
                    <td className="py-2.5 px-3">
                      {task.assignee ? (
                        <div className="flex items-center gap-2">
                          <UserAvatar
                            name={task.assignee.name}
                            avatarUrl={task.assignee.avatarUrl}
                            size="xs"
                          />
                          <span className="text-xs text-[#374151] whitespace-nowrap">
                            {task.assignee.name}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-[#9CA3AF]">Unassigned</span>
                      )}
                    </td>

                    {/* Priority */}
                    <td className="py-2.5 px-3">
                      <PriorityBadge priority={task.priority} />
                    </td>

                    {/* Inline Status Select */}
                    <td className="py-2.5 px-3">
                      <Select
                        value={task.status}
                        onValueChange={(v) =>
                          handleStatusChange(task.id, v as TaskStatus)
                        }
                      >
                        <SelectTrigger className="h-7 w-[124px] text-xs px-2">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="TODO">To Do</SelectItem>
                          <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                          <SelectItem value="IN_REVIEW">In Review</SelectItem>
                          <SelectItem value="DONE">Done</SelectItem>
                        </SelectContent>
                      </Select>
                      {task.status === "DONE" && task.completedBy && (
                        <p
                          className="mt-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 truncate max-w-[140px]"
                          title={`Marked Done by ${task.completedBy.name}`}
                        >
                          Done by {task.completedBy.name}
                        </p>
                      )}
                    </td>

                    {/* Due Date */}
                    <td className="py-2.5 px-3">
                      <span
                        className={cn(
                          "text-xs whitespace-nowrap",
                          overdue
                            ? "font-semibold text-[#EF4444]"
                            : "text-[#525866]"
                        )}
                      >
                        {formatCompactDate(task.dueDate)}
                      </span>
                    </td>

                    {/* Progress */}
                    <td className="py-2.5 pl-3 pr-4">
                      <div className="flex items-center gap-2">
                        <Progress
                          value={getDisplayTaskProgress(task)}
                          className="h-1.5 flex-1"
                        />
                        <span className="text-[11px] font-medium text-[#525866] w-8 text-right">
                          {getDisplayTaskProgress(task)}%
                        </span>
                      </div>
                    </td>
                  </tr>

                  {/* Expanded Nested Subtask Rows */}
                  {hasSubtasks &&
                    isExpanded &&
                    task.subtasks.map((sub) => {
                      const subDone = sub.status === "DONE";
                      const subOverdue = isTaskOverdue(sub.dueDate, sub.status);
                      return (
                        <tr
                          key={sub.id}
                          className="bg-[#FAFBFC] hover:bg-[#F3F5F9] transition-colors"
                        >
                          <td className="py-2 pl-11 pr-3">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleStatusChange(
                                    sub.id,
                                    sub.status === "TODO"
                                      ? "IN_PROGRESS"
                                      : subDone
                                      ? "TODO"
                                      : "DONE",
                                    true,
                                    task.id
                                  )
                                }
                                className="shrink-0 text-[#737987] hover:text-[#B55E27]"
                              >
                                {subDone ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                                ) : (
                                  <Circle className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectTask(sub.id)}
                                className="flex items-center gap-1.5 text-left min-w-0"
                              >
                                <span className="font-mono text-[10.5px] text-[#9CA3AF]">
                                  {sub.taskKey}
                                </span>
                                <span
                                  className={cn(
                                    "truncate text-[12.5px]",
                                    subDone
                                      ? "line-through text-[#9CA3AF]"
                                      : "text-[#374151]"
                                  )}
                                >
                                  {sub.title}
                                </span>
                              </button>
                            </div>
                          </td>
                          {showProjectColumn && (
                            <td className="py-2 px-3 text-[11px] text-[#9CA3AF]">
                              Subtask
                            </td>
                          )}
                          <td className="py-2 px-3">
                            {sub.assignee ? (
                              <div className="flex items-center gap-1.5">
                                <UserAvatar
                                  name={sub.assignee.name}
                                  avatarUrl={sub.assignee.avatarUrl}
                                  size="xs"
                                />
                                <span className="text-[11.5px] text-[#525866]">
                                  {sub.assignee.name}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#9CA3AF]">—</span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <PriorityBadge priority={sub.priority} />
                          </td>
                          <td className="py-2 px-3">
                            <Select
                              value={sub.status}
                              onValueChange={(v) =>
                                handleStatusChange(
                                  sub.id,
                                  v as TaskStatus,
                                  true,
                                  task.id
                                )
                              }
                            >
                              <SelectTrigger className="h-6 w-[116px] text-[11px] px-2">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="TODO">To Do</SelectItem>
                                <SelectItem value="IN_PROGRESS">
                                  In Progress
                                </SelectItem>
                                <SelectItem value="IN_REVIEW">
                                  In Review
                                </SelectItem>
                                <SelectItem value="DONE">Done</SelectItem>
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={cn(
                                "text-[11.5px]",
                                subOverdue
                                  ? "font-medium text-[#EF4444]"
                                  : "text-[#737987]"
                              )}
                            >
                              {formatCompactDate(sub.dueDate)}
                            </span>
                          </td>
                          <td className="py-2 pl-3 pr-4 text-right text-[11px] text-[#737987]">
                            {getStatusProgressScore(sub.status)}%
                          </td>
                        </tr>
                      );
                    })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      <PaginationBar
        currentPage={currentPage}
        totalItems={tasks.length}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        itemLabel="tasks"
        className="rounded-none border-0 border-t border-[#EAECF0]"
      />
    </div>
  );
}
