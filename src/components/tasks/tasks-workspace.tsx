"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  GanttChartSquare,
  Kanban,
  List,
  Plus,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from "@/components/icons";
import type { Priority, Role, TaskStatus } from "@prisma/client";
import type {
  ProjectSummary,
  TagSummary,
  TaskListItem,
  UserSummary,
} from "@/types";
import { cn, getDisplayTaskProgress } from "@/lib/utils";
import { matchesPhoneticQuery } from "@/lib/search/phonetic";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { KanbanBoard } from "@/components/tasks/kanban-board";
import { TaskListView } from "@/components/tasks/task-list-view";
import { TaskCalendarView } from "@/components/tasks/task-calendar-view";
import {
  TaskTimelineView,
  type TimelineMilestone,
} from "@/components/tasks/task-timeline-view";
import { TaskDetailDrawer } from "@/components/tasks/task-detail-drawer";
import { CreateTaskDialog } from "@/components/tasks/create-task-dialog";

type ViewMode = "kanban" | "list" | "calendar" | "timeline";
type SortField = "updated" | "dueDate" | "priority" | "title" | "progress";

const PRIORITY_WEIGHT: Record<Priority, number> = {
  MAYDAY: 5,
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

interface TasksWorkspaceProps {
  initialTasks: TaskListItem[];
  milestones?: TimelineMilestone[];
  projects: ProjectSummary[];
  users: UserSummary[];
  tags: TagSummary[];
  currentUserId: string;
  currentUserRole: Role;
  canManageProject?: boolean;
  fixedProjectId?: string;
  defaultView?: ViewMode;
  showScopeToggle?: boolean;
  defaultScope?: "mine" | "all";
  title?: string;
  subtitle?: string;
}

export function TasksWorkspace({
  initialTasks,
  milestones = [],
  projects,
  users,
  tags,
  currentUserId,
  currentUserRole,
  canManageProject = false,
  fixedProjectId,
  defaultView = "kanban",
  showScopeToggle = false,
  defaultScope = "all",
  title,
  subtitle,
}: TasksWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tasks, setTasks] = useState<TaskListItem[]>(initialTasks);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [view, setView] = useState<ViewMode>(() => {
    const pv = searchParams.get("view");
    if (pv === "kanban" || pv === "list" || pv === "calendar" || pv === "timeline") {
      return pv;
    }
    return defaultView;
  });
  const [scope, setScope] = useState<"mine" | "all">(() => {
    const ps = searchParams.get("scope");
    if (ps === "mine" || ps === "all") return ps;
    return defaultScope;
  });

  // Filters & search
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState<string>(
    fixedProjectId || "ALL"
  );
  const [statusFilter, setStatusFilter] = useState<string>(
    searchParams.get("status") || "ALL"
  );
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL");
  const [flaggedOnly, setFlaggedOnly] = useState<boolean>(
    searchParams.get("flagged") === "1"
  );
  const [sortBy, setSortBy] = useState<SortField>("updated");

  // Modals & Drawer
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    searchParams.get("taskId")
  );
  const [drawerOpen, setDrawerOpen] = useState(!!searchParams.get("taskId"));
  const [createOpen, setCreateOpen] = useState(false);
  const [quickStatus, setQuickStatus] = useState<TaskStatus>("TODO");

  useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  // Real-time Jira/t0ggles-style delta-patch updates from SSE push (zero polling)
  useEffect(() => {
    const scheduleRefresh = () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        router.refresh();
      }, 400);
    };

    const onTaskEvent = (event: Event) => {
      const ev = (
        event as CustomEvent<{
          action: "created" | "updated" | "deleted";
          projectId: string;
          taskId: string;
          parentId?: string | null;
          actorId: string;
          patch?: {
            status?: TaskStatus;
            position?: number;
            priority?: Priority;
            progress?: number;
            title?: string;
            assigneeId?: string | null;
            updatedAt?: string;
          };
        }>
      ).detail;
      if (!ev) return;
      if (fixedProjectId && ev.projectId !== fixedProjectId) return;
      if (ev.actorId === currentUserId) return;

      if (ev.action === "deleted") {
        if (!ev.parentId) {
          setTasks((prev) => prev.filter((t) => t.id !== ev.taskId));
        } else {
          setTasks((prev) =>
            prev.map((t) =>
              t.id === ev.parentId
                ? {
                    ...t,
                    subtasks: t.subtasks.filter((s) => s.id !== ev.taskId),
                    _count: {
                      ...t._count,
                      subtasks: Math.max(0, t._count.subtasks - 1),
                    },
                  }
                : t
            )
          );
        }
        return;
      }

      if (ev.action === "updated" && ev.patch) {
        const p = ev.patch;
        if (!ev.parentId) {
          let matched = false;
          let assigneeChanged = false;
          setTasks((prev) =>
            prev.map((t) => {
              if (t.id !== ev.taskId) return t;
              matched = true;
              if (
                p.assigneeId !== undefined &&
                p.assigneeId !== t.assigneeId
              ) {
                assigneeChanged = true;
              }
              return {
                ...t,
                ...(p.status !== undefined ? { status: p.status } : {}),
                ...(p.position !== undefined ? { position: p.position } : {}),
                ...(p.priority !== undefined ? { priority: p.priority } : {}),
                ...(p.progress !== undefined ? { progress: p.progress } : {}),
                ...(p.title !== undefined ? { title: p.title } : {}),
                ...(p.assigneeId !== undefined
                  ? { assigneeId: p.assigneeId }
                  : {}),
                ...(p.updatedAt !== undefined
                  ? { updatedAt: p.updatedAt }
                  : {}),
              };
            })
          );
          if (!matched || assigneeChanged) {
            scheduleRefresh();
          }
        } else {
          setTasks((prev) =>
            prev.map((t) =>
              t.id === ev.parentId
                ? {
                    ...t,
                    subtasks: t.subtasks.map((s) =>
                      s.id === ev.taskId
                        ? {
                            ...s,
                            ...(p.status !== undefined
                              ? { status: p.status }
                              : {}),
                            ...(p.priority !== undefined
                              ? { priority: p.priority }
                              : {}),
                            ...(p.progress !== undefined
                              ? { progress: p.progress }
                              : {}),
                            ...(p.title !== undefined
                              ? { title: p.title }
                              : {}),
                            ...(p.assigneeId !== undefined
                              ? { assigneeId: p.assigneeId }
                              : {}),
                          }
                        : s
                    ),
                  }
                : t
            )
          );
          scheduleRefresh();
        }
        return;
      }

      // New task created or metadata update (comments/links/attachments)
      scheduleRefresh();
    };

    window.addEventListener("meridian:task-event", onTaskEvent);
    return () => {
      window.removeEventListener("meridian:task-event", onTaskEvent);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [currentUserId, fixedProjectId, router]);

  useEffect(() => {
    const paramTaskId = searchParams.get("taskId");
    if (paramTaskId) {
      setSelectedTaskId(paramTaskId);
      setDrawerOpen(true);
    }
    const pv = searchParams.get("view");
    if (pv === "kanban" || pv === "list" || pv === "calendar" || pv === "timeline") {
      setView(pv);
    }
    const ps = searchParams.get("scope");
    if (ps === "mine" || ps === "all") {
      setScope(ps);
    }
    if (searchParams.get("flagged") === "1") {
      setFlaggedOnly(true);
    }
  }, [searchParams]);

  const canCreate =
    currentUserRole === "ADMIN" ||
    currentUserRole === "MANAGER" ||
    canManageProject;

  const myTasksCount = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.assigneeId === currentUserId ||
          t.collaborators.some((c) => c.user.id === currentUserId)
      ).length,
    [tasks, currentUserId]
  );

  const flaggedCount = useMemo(
    () => tasks.filter((t) => t.qaBypassed && t.status === "DONE").length,
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (flaggedOnly && !(t.qaBypassed && t.status === "DONE")) {
        return false;
      }
      if (
        showScopeToggle &&
        scope === "mine" &&
        t.assigneeId !== currentUserId &&
        !t.collaborators.some((c) => c.user.id === currentUserId)
      ) {
        return false;
      }
      if (projectFilter !== "ALL" && t.projectId !== projectFilter) return false;
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter)
        return false;
      if (assigneeFilter === "UNASSIGNED" && t.assigneeId !== null) return false;
      if (
        assigneeFilter !== "ALL" &&
        assigneeFilter !== "UNASSIGNED" &&
        t.assigneeId !== assigneeFilter &&
        !t.collaborators.some((c) => c.user.id === assigneeFilter)
      ) {
        return false;
      }
      if (q) {
        const matched = matchesPhoneticQuery(q, [
          t.title,
          t.taskKey,
          t.assignee?.name,
          ...t.subtasks.map((s) => s.title),
        ]);
        if (!matched) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "dueDate": {
          const ad = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
          const bd = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
          return ad - bd;
        }
        case "priority":
          return (
            (PRIORITY_WEIGHT[b.priority] ?? 0) -
            (PRIORITY_WEIGHT[a.priority] ?? 0)
          );
        case "title":
          return a.title.localeCompare(b.title);
        case "progress":
          return getDisplayTaskProgress(b) - getDisplayTaskProgress(a);
        default:
          return (
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
      }
    });
  }, [
    tasks,
    search,
    projectFilter,
    statusFilter,
    priorityFilter,
    assigneeFilter,
    flaggedOnly,
    sortBy,
    showScopeToggle,
    scope,
    currentUserId,
  ]);

  const hasActiveFilters =
    search.trim() !== "" ||
    (!fixedProjectId && projectFilter !== "ALL") ||
    statusFilter !== "ALL" ||
    priorityFilter !== "ALL" ||
    assigneeFilter !== "ALL" ||
    flaggedOnly;

  const clearFilters = () => {
    setSearch("");
    if (!fixedProjectId) setProjectFilter("ALL");
    setStatusFilter("ALL");
    setPriorityFilter("ALL");
    setAssigneeFilter("ALL");
    setFlaggedOnly(false);
  };

  const handleOpenTask = (id: string) => {
    setSelectedTaskId(id);
    setDrawerOpen(true);
  };

  const handleQuickAdd = (status: TaskStatus) => {
    setQuickStatus(status);
    setCreateOpen(true);
  };

  const viewTabs: { id: ViewMode; label: string; icon: typeof Kanban }[] = [
    { id: "kanban", label: "Board", icon: Kanban },
    { id: "list", label: "List", icon: List },
    { id: "calendar", label: "Calendar", icon: Calendar },
    { id: "timeline", label: "Timeline", icon: GanttChartSquare },
  ];

  const activeFilterCount =
    (!fixedProjectId && projectFilter !== "ALL" ? 1 : 0) +
    (statusFilter !== "ALL" ? 1 : 0) +
    (priorityFilter !== "ALL" ? 1 : 0) +
    (assigneeFilter !== "ALL" ? 1 : 0) +
    (flaggedOnly ? 1 : 0);

  const statusLabels: Record<string, string> = {
    TODO: "To Do",
    IN_PROGRESS: "In Progress",
    IN_REVIEW: "In Review",
    DONE: "Done",
  };
  const priorityLabels: Record<string, string> = {
    MAYDAY: "Mayday",
    URGENT: "Urgent",
    HIGH: "High",
    MEDIUM: "Medium",
    LOW: "Low",
  };

  return (
    <div className="space-y-4">
      {/* Optional Page Title Header */}
      {title && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[24px] font-semibold tracking-tight text-[#20232B]">
                {title}
              </h1>
              <span className="dm-pill inline-flex items-center rounded-full border border-[#EAECF0] bg-white px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#737987] shadow-subtle">
                {filteredTasks.length}{" "}
                {filteredTasks.length === 1 ? "task" : "tasks"}
              </span>
            </div>
            {subtitle && (
              <p className="text-[13px] text-[#737987] mt-0.5">{subtitle}</p>
            )}
          </div>
          {canCreate && projects.length > 0 && (
            <Button
              size="sm"
              onClick={() => {
                setQuickStatus("TODO");
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Task
            </Button>
          )}
        </div>
      )}

      {/* Clean Single-Row Categorized Toolbar */}
      <div className="space-y-2.5">
        <div className="dm-card flex flex-wrap items-center justify-between gap-2.5 rounded-[24px] border border-[#EAECF0] bg-white px-3 py-2.5 shadow-subtle">
          {/* Left Category: Scope & View */}
          <div className="flex flex-wrap items-center gap-2">
            {showScopeToggle && (
              <div className="dm-well inline-flex items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-1">
                <button
                  type="button"
                  onClick={() => setScope("mine")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                    scope === "mine"
                      ? "bg-[#FBF2EC] text-[#9E4F1E] shadow-subtle dark:border dark:border-[#E29763]/30 dark:bg-[#E29763]/[0.15] dark:text-[#F0B489] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : "text-[#737987] hover:text-[#20232B]"
                  )}
                >
                  My Tasks
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0 text-[10px] tabular-nums",
                      scope === "mine"
                        ? "bg-[#B55E27]/15 text-[#9E4F1E] dark:bg-[#E29763]/20 dark:text-[#F0B489]"
                        : "bg-[#EAECF0] text-[#525866]"
                    )}
                  >
                    {myTasksCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setScope("all")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                    scope === "all"
                      ? "bg-[#FBF2EC] text-[#9E4F1E] shadow-subtle dark:border dark:border-[#E29763]/30 dark:bg-[#E29763]/[0.15] dark:text-[#F0B489] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : "text-[#737987] hover:text-[#20232B]"
                  )}
                >
                  All Tasks
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0 text-[10px] tabular-nums",
                      scope === "all"
                        ? "bg-[#B55E27]/15 text-[#9E4F1E] dark:bg-[#E29763]/20 dark:text-[#F0B489]"
                        : "bg-[#EAECF0] text-[#525866]"
                    )}
                  >
                    {tasks.length}
                  </span>
                </button>
              </div>
            )}

            <div className="dm-well inline-flex items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-1">
              {viewTabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setView(tab.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                      view === tab.id
                        ? "bg-white text-[#20232B] shadow-subtle dark:bg-[#1C1F26] dark:text-[#ECEEF2] dark:border dark:border-white/[0.08] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                        : "text-[#737987] hover:text-[#20232B]"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Category: Search + Categorized Filter & Sort Popover */}
          <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
            <div className="relative min-w-[190px] max-w-[260px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                className="dm-well h-9 w-full rounded-full border border-[#E2E6EE] bg-white pl-9 pr-7 text-xs text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] dark:focus:border-[#E29763]/55 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#9CA3AF] hover:text-[#20232B]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  data-kubai-trigger
                  className={cn(
                    "dm-pill inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-all",
                    activeFilterCount > 0 || sortBy !== "updated"
                      ? "border-[#B55E27]/40 bg-[#FBF2EC] text-[#9E4F1E] dark:border-[#E29763]/35 dark:bg-[#E29763]/[0.14] dark:text-[#F0B489]"
                      : "border-[#E2E6EE] bg-white text-[#525866] hover:text-[#20232B]"
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Filter &amp; Sort</span>
                  {activeFilterCount > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B55E27] dark:bg-[#E29763]/30 px-1 text-[10px] font-semibold text-white dark:text-[#F0B489] tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[340px] p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#20232B]">
                    Filter &amp; Display
                  </span>
                  {(hasActiveFilters || sortBy !== "updated") && (
                    <button
                      type="button"
                      onClick={() => {
                        clearFilters();
                        setSortBy("updated");
                      }}
                      className="text-[11px] font-medium text-[#B55E27] hover:underline"
                    >
                      Reset all
                    </button>
                  )}
                </div>

                {/* Category: Filter By */}
                <div className="space-y-2.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                    Filter by
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {!fixedProjectId && (
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-[#737987]">
                          Project
                        </label>
                        <Select
                          value={projectFilter}
                          onValueChange={setProjectFilter}
                        >
                          <SelectTrigger className="h-8 w-full text-xs">
                            <SelectValue placeholder="All Projects" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ALL">All Projects</SelectItem>
                            {projects.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#737987]">
                        Status
                      </label>
                      <Select
                        value={statusFilter}
                        onValueChange={setStatusFilter}
                      >
                        <SelectTrigger className="h-8 w-full text-xs">
                          <SelectValue placeholder="All Statuses" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">All Statuses</SelectItem>
                          <SelectItem value="TODO">To Do</SelectItem>
                          <SelectItem value="IN_PROGRESS">
                            In Progress
                          </SelectItem>
                          <SelectItem value="IN_REVIEW">In Review</SelectItem>
                          <SelectItem value="DONE">Done</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#737987]">
                        Priority
                      </label>
                      <Select
                        value={priorityFilter}
                        onValueChange={setPriorityFilter}
                      >
                        <SelectTrigger className="h-8 w-full text-xs">
                          <SelectValue placeholder="All Priorities" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">All Priorities</SelectItem>
                          <SelectItem value="MAYDAY">
                            Mayday (Same-day)
                          </SelectItem>
                          <SelectItem value="URGENT">Urgent</SelectItem>
                          <SelectItem value="HIGH">High</SelectItem>
                          <SelectItem value="MEDIUM">Medium</SelectItem>
                          <SelectItem value="LOW">Low</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#737987]">
                        Assignee
                      </label>
                      <Select
                        value={assigneeFilter}
                        onValueChange={setAssigneeFilter}
                      >
                        <SelectTrigger className="h-8 w-full text-xs">
                          <SelectValue placeholder="All Assignees" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">All Assignees</SelectItem>
                          <SelectItem value="UNASSIGNED">Unassigned</SelectItem>
                          {users.map((u) => (
                            <SelectItem key={u.id} value={u.id}>
                              {u.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {(flaggedCount > 0 || flaggedOnly) && (
                    <button
                      type="button"
                      onClick={() => setFlaggedOnly((prev) => !prev)}
                      className={cn(
                        "inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                        flaggedOnly
                          ? "border-red-600 bg-red-600 text-white"
                          : "border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
                      )}
                      title="Filter tickets forcefully marked Done without QA / Testing"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      QA Bypassed ({flaggedCount})
                    </button>
                  )}
                </div>

                {/* Category: Sort By */}
                <div className="space-y-2 border-t border-[#EAECF0] pt-3">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                    Sort by
                  </p>
                  <Select
                    value={sortBy}
                    onValueChange={(v) => setSortBy(v as SortField)}
                  >
                    <SelectTrigger className="h-8 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="updated">Recently Updated</SelectItem>
                      <SelectItem value="dueDate">Due Date</SelectItem>
                      <SelectItem value="priority">Priority</SelectItem>
                      <SelectItem value="progress">Progress</SelectItem>
                      <SelectItem value="title">Title (A-Z)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </PopoverContent>
            </Popover>

            {!title && canCreate && projects.length > 0 && (
              <Button
                size="sm"
                className="h-9"
                onClick={() => {
                  setQuickStatus("TODO");
                  setCreateOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Task
              </Button>
            )}
          </div>
        </div>

        {/* Contextual Active Filter Chips (only visible when filters are active) */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            {!fixedProjectId && projectFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setProjectFilter("ALL")}
                className="dm-pill inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#525866] hover:text-[#20232B]"
              >
                <span>
                  Project:{" "}
                  {projects.find((p) => p.id === projectFilter)?.name ||
                    "Selected"}
                </span>
                <X className="h-3 w-3 text-[#9CA3AF]" />
              </button>
            )}
            {statusFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className="dm-pill inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#525866] hover:text-[#20232B]"
              >
                <span>Status: {statusLabels[statusFilter] || statusFilter}</span>
                <X className="h-3 w-3 text-[#9CA3AF]" />
              </button>
            )}
            {priorityFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setPriorityFilter("ALL")}
                className="dm-pill inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#525866] hover:text-[#20232B]"
              >
                <span>
                  Priority: {priorityLabels[priorityFilter] || priorityFilter}
                </span>
                <X className="h-3 w-3 text-[#9CA3AF]" />
              </button>
            )}
            {assigneeFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setAssigneeFilter("ALL")}
                className="dm-pill inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#525866] hover:text-[#20232B]"
              >
                <span>
                  Assignee:{" "}
                  {assigneeFilter === "UNASSIGNED"
                    ? "Unassigned"
                    : users.find((u) => u.id === assigneeFilter)?.name ||
                      "Selected"}
                </span>
                <X className="h-3 w-3 text-[#9CA3AF]" />
              </button>
            )}
            {flaggedOnly && (
              <button
                type="button"
                onClick={() => setFlaggedOnly(false)}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700"
              >
                <span>QA Bypassed</span>
                <X className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-full px-2 py-1 text-[11px] font-medium text-[#B55E27] hover:bg-[#FBF2EC]"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Active View */}
      {view === "kanban" && (
        <KanbanBoard
          tasks={filteredTasks}
          onTasksChange={setTasks}
          onSelectTask={handleOpenTask}
          onQuickAdd={handleQuickAdd}
          canCreate={canCreate}
          currentUserId={currentUserId}
          currentUserRole={currentUserRole}
          canManageProject={canManageProject}
        />
      )}

      {view === "list" && (
        <TaskListView
          tasks={filteredTasks}
          onSelectTask={handleOpenTask}
          onTasksChange={setTasks}
          showProjectColumn={!fixedProjectId}
        />
      )}

      {view === "calendar" && (
        <TaskCalendarView
          tasks={filteredTasks}
          onSelectTask={handleOpenTask}
        />
      )}

      {view === "timeline" && (
        <TaskTimelineView
          tasks={filteredTasks}
          milestones={
            projectFilter === "ALL"
              ? milestones
              : milestones.filter((m) => m.projectId === projectFilter)
          }
          onSelectTask={handleOpenTask}
        />
      )}

      {/* Task Detail Side Drawer */}
      <TaskDetailDrawer
        taskId={selectedTaskId}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        currentUserId={currentUserId}
        currentUserRole={currentUserRole}
        users={users}
        tags={tags}
        allProjectTasks={tasks.flatMap((t) => [
          {
            id: t.id,
            taskKey: t.taskKey,
            title: t.title,
            projectId: t.projectId,
            status: t.status,
            isSubtask: false,
          },
          ...t.subtasks.map((s) => ({
            id: s.id,
            taskKey: s.taskKey,
            title: s.title,
            projectId: t.projectId,
            status: s.status,
            isSubtask: true,
          })),
        ])}
      />

      {/* Create Task Dialog */}
      {canCreate && (
        <CreateTaskDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          projects={projects}
          users={users}
          tags={tags}
          defaultProjectId={fixedProjectId || projects[0]?.id}
          defaultStatus={quickStatus}
          availableDependencies={tasks.flatMap((t) => [
            {
              id: t.id,
              taskKey: t.taskKey,
              title: t.title,
              projectId: t.projectId,
              status: t.status,
              isSubtask: false,
            },
            ...t.subtasks.map((s) => ({
              id: s.id,
              taskKey: s.taskKey,
              title: s.title,
              projectId: t.projectId,
              status: s.status,
              isSubtask: true,
            })),
          ])}
          onCreated={(newTask) => {
            if (newTask) {
              setTasks((prev) => [newTask, ...prev]);
            }
          }}
        />
      )}
    </div>
  );
}
