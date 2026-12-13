"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartArea,
  ChartColumn,
  Download,
  FileText,
  Flame,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Trophy,
  X,
} from "@/components/icons";
import type { StreakMetrics } from "@/lib/queries/streak";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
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
import { UserAvatar } from "@/components/ui/avatar";
import { ProjectStatusBadge } from "@/components/shared/badges";
import type { Priority, ProjectStatus, TaskStatus } from "@prisma/client";

export interface ReportTaskRecord {
  id: string;
  projectId: string;
  assigneeId: string | null;
  status: TaskStatus;
  priority: Priority;
  createdAt: string;
  dueDate: string | null;
  completedAt: string | null;
}

export interface ReportProjectRecord {
  id: string;
  code: string;
  name: string;
  color: string;
  status: ProjectStatus;
  managerName: string;
}

export interface ReportUserRecord {
  id: string;
  name: string;
  departmentId: string | null;
  avatarUrl?: string | null;
}

export interface ReportDepartmentRecord {
  id: string;
  name: string;
}

export interface ReportsDataset {
  tasks: ReportTaskRecord[];
  projects: ReportProjectRecord[];
  users: ReportUserRecord[];
  departments: ReportDepartmentRecord[];
}

interface PaginatedStreakRow {
  user: {
    id: string;
    name: string;
    avatarUrl: string | null;
    departmentId: string | null;
    departmentName: string;
  };
  metrics: StreakMetrics;
  topProjects: Array<{
    projectId: string;
    code: string;
    name: string;
    color: string;
    currentStreak: number;
    longestStreak: number;
    totalActiveDays: number;
  }>;
}

interface PaginatedStreaksResponse {
  items: PaginatedStreakRow[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
  summary: {
    activeCount: number;
    loggedTodayCount: number;
    topStreak: number;
  };
}

type DateRangeFilter = "ALL" | "7D" | "30D" | "90D" | "THIS_MONTH";
type StatusFilter = "ALL" | TaskStatus | "OVERDUE";

const DATE_RANGE_OPTIONS: { value: DateRangeFilter; label: string }[] = [
  { value: "ALL", label: "All Time" },
  { value: "7D", label: "7D" },
  { value: "30D", label: "30D" },
  { value: "90D", label: "90D" },
  { value: "THIS_MONTH", label: "Month" },
];

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
}

function GlassReportTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="dm-card min-w-[146px] rounded-2xl border border-[#D5DCE6] bg-white/95 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md dark:border-white/[0.10] dark:bg-[#14161B]/95">
      {label && (
        <p className="mb-1.5 text-[11px] font-semibold text-[#20232B] dark:text-[#F1F3F7]">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-4 text-[11.5px]"
          >
            <span className="flex items-center gap-2 text-[#525866] dark:text-[#9CA3B2]">
              <span
                className="h-2.5 w-1 rounded-full"
                style={{ backgroundColor: entry.color || "#E29763" }}
              />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
              {entry.value ?? 0}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatShortDay(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function ReportsClient({ dataset }: { dataset: ReportsDataset }) {
  const [dateRange, setDateRange] = useState<DateRangeFilter>("ALL");
  const [projectId, setProjectId] = useState<string>("ALL");
  const [departmentId, setDepartmentId] = useState<string>("ALL");
  const [employeeId, setEmployeeId] = useState<string>("ALL");
  const [priority, setPriority] = useState<string>("ALL");
  const [status, setStatus] = useState<StatusFilter>("ALL");

  // Interactive chart toggles
  const [velocityMode, setVelocityMode] = useState<"area" | "bar">("area");
  const [breakdownTab, setBreakdownTab] = useState<"stages" | "priority">(
    "stages"
  );
  const [workloadMode, setWorkloadMode] = useState<"bars" | "chart">("bars");
  const [hoveredStage, setHoveredStage] = useState<string | null>(null);
  const [streakProjectId, setStreakProjectId] = useState<string>("ALL");
  const [streakEmployeeId, setStreakEmployeeId] = useState<string>("ALL");
  const [streakStatusFilter, setStreakStatusFilter] = useState<
    "ALL" | "ACTIVE" | "AT_RISK" | "INACTIVE"
  >("ALL");
  const [streakPage, setStreakPage] = useState<number>(1);
  const [streakPageSize, setStreakPageSize] = useState<number>(10);
  const [streakData, setStreakData] = useState<PaginatedStreaksResponse | null>(
    null
  );
  const [streakLoading, setStreakLoading] = useState<boolean>(true);

  // Effective filters for Employee Streaks: honor top-level Report filters if set,
  // otherwise use the dedicated Employee Streaks dropdowns.
  const effectiveStreakProjectId =
    projectId !== "ALL" ? projectId : streakProjectId;
  const effectiveStreakEmployeeId =
    employeeId !== "ALL" ? employeeId : streakEmployeeId;

  const dimensionFilterCount = [
    projectId !== "ALL",
    departmentId !== "ALL",
    employeeId !== "ALL",
    priority !== "ALL",
    status !== "ALL",
  ].filter(Boolean).length;

  const activeFilterCount =
    dimensionFilterCount + (dateRange !== "ALL" ? 1 : 0);

  const resetFilters = () => {
    setDateRange("ALL");
    setProjectId("ALL");
    setDepartmentId("ALL");
    setEmployeeId("ALL");
    setPriority("ALL");
    setStatus("ALL");
    setStreakProjectId("ALL");
    setStreakEmployeeId("ALL");
    setStreakStatusFilter("ALL");
    setStreakPage(1);
  };

  // Narrow employee dropdown when a department is chosen
  const availableUsers = useMemo(() => {
    if (departmentId === "ALL") return dataset.users;
    return dataset.users.filter((u) => u.departmentId === departmentId);
  }, [dataset.users, departmentId]);

  const userDepartmentMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const u of dataset.users) {
      map.set(u.id, u.departmentId);
    }
    return map;
  }, [dataset.users]);

  const departmentNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of dataset.departments) {
      map.set(d.id, d.name);
    }
    return map;
  }, [dataset.departments]);

  const projectByIdMap = useMemo(() => {
    const map = new Map<string, ReportProjectRecord>();
    for (const p of dataset.projects) {
      map.set(p.id, p);
    }
    return map;
  }, [dataset.projects]);

  // Reset streak pagination to page 1 when any streak filter changes
  useEffect(() => {
    setStreakPage(1);
  }, [
    effectiveStreakProjectId,
    effectiveStreakEmployeeId,
    departmentId,
    streakStatusFilter,
    streakPageSize,
  ]);

  // Fetch paginated employee streaks from backend API
  useEffect(() => {
    const controller = new AbortController();
    setStreakLoading(true);

    const qs = new URLSearchParams({
      page: String(streakPage),
      pageSize: String(streakPageSize),
      projectId: effectiveStreakProjectId,
      employeeId: effectiveStreakEmployeeId,
      departmentId,
      status: streakStatusFilter,
    });

    fetch(`/api/reports/streaks?${qs.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: PaginatedStreaksResponse | null) => {
        if (json && !controller.signal.aborted) {
          setStreakData(json);
        }
      })
      .catch(() => {
        // Ignore aborts
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setStreakLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    streakPage,
    streakPageSize,
    effectiveStreakProjectId,
    effectiveStreakEmployeeId,
    departmentId,
    streakStatusFilter,
  ]);

  const streakRows = streakData?.items ?? [];
  const streakPagination = streakData?.pagination ?? {
    page: streakPage,
    pageSize: streakPageSize,
    totalItems: 0,
    totalPages: 1,
  };
  const streakSummary = streakData?.summary ?? {
    activeCount: 0,
    loggedTodayCount: 0,
    topStreak: 0,
  };

  const data = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    let rangeStart: Date | null = null;
    if (dateRange === "7D") {
      rangeStart = new Date(todayStart.getTime() - 7 * 86_400_000);
    } else if (dateRange === "30D") {
      rangeStart = new Date(todayStart.getTime() - 30 * 86_400_000);
    } else if (dateRange === "90D") {
      rangeStart = new Date(todayStart.getTime() - 90 * 86_400_000);
    } else if (dateRange === "THIS_MONTH") {
      rangeStart = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    const isOverdue = (t: ReportTaskRecord) =>
      t.status !== "DONE" &&
      Boolean(t.dueDate && new Date(t.dueDate) < todayStart);

    const filteredTasks = dataset.tasks.filter((t) => {
      if (projectId !== "ALL" && t.projectId !== projectId) return false;
      if (employeeId !== "ALL" && t.assigneeId !== employeeId) return false;
      if (departmentId !== "ALL") {
        const assigneeDept = t.assigneeId
          ? userDepartmentMap.get(t.assigneeId)
          : null;
        if (assigneeDept !== departmentId) return false;
      }
      if (priority !== "ALL" && t.priority !== priority) return false;
      if (status === "OVERDUE") {
        if (!isOverdue(t)) return false;
      } else if (status !== "ALL" && t.status !== status) {
        return false;
      }
      if (rangeStart) {
        const created = new Date(t.createdAt);
        const completed = t.completedAt ? new Date(t.completedAt) : null;
        const due = t.dueDate ? new Date(t.dueDate) : null;
        const inWindow =
          created >= rangeStart ||
          (completed !== null && completed >= rangeStart) ||
          (due !== null && due >= rangeStart);
        if (!inWindow) return false;
      }
      return true;
    });

    const totalTasks = filteredTasks.length;
    const completedTasks = filteredTasks.filter(
      (t) => t.status === "DONE"
    ).length;
    const overdueTasks = filteredTasks.filter(isOverdue).length;

    const completedWithDue = filteredTasks.filter(
      (t) => t.status === "DONE" && t.dueDate && t.completedAt
    );
    const onTimeCompleted = completedWithDue.filter(
      (t) => new Date(t.completedAt!) <= new Date(t.dueDate!)
    ).length;
    const onTimeRate =
      completedWithDue.length > 0
        ? Math.round((onTimeCompleted / completedWithDue.length) * 100)
        : completedTasks > 0
        ? 100
        : 0;

    // Velocity trend series derived from filtered tasks
    const bucketCount =
      dateRange === "7D" ? 7 : dateRange === "90D" ? 12 : 14;
    const stepDays =
      dateRange === "7D"
        ? 1
        : dateRange === "30D" || dateRange === "THIS_MONTH"
        ? 2
        : dateRange === "90D"
        ? 7
        : 1;

    const velocitySeries = Array.from({ length: bucketCount }).map((_, idx) => {
      const endOffset = (bucketCount - 1 - idx) * stepDays;
      const bucketEnd = new Date(
        todayStart.getTime() - (endOffset - 1) * 86_400_000
      );
      const bucketStart = new Date(
        bucketEnd.getTime() - stepDays * 86_400_000
      );

      let created = 0;
      let completed = 0;
      for (const t of filteredTasks) {
        const cAt = new Date(t.createdAt);
        if (cAt >= bucketStart && cAt < bucketEnd) created += 1;
        if (t.completedAt) {
          const dAt = new Date(t.completedAt);
          if (dAt >= bucketStart && dAt < bucketEnd) completed += 1;
        }
      }

      return {
        label: formatShortDay(bucketStart),
        created,
        completed,
      };
    });

    const velocityCreatedTotal = velocitySeries.reduce(
      (s, b) => s + b.created,
      0
    );
    const velocityCompletedTotal = velocitySeries.reduce(
      (s, b) => s + b.completed,
      0
    );

    const statusBreakdown = [
      {
        name: "To Do",
        value: filteredTasks.filter((t) => t.status === "TODO").length,
        color: "#94A3B8",
      },
      {
        name: "In Progress",
        value: filteredTasks.filter((t) => t.status === "IN_PROGRESS").length,
        color: "#3B82F6",
      },
      {
        name: "In Review",
        value: filteredTasks.filter((t) => t.status === "IN_REVIEW").length,
        color: "#F59E0B",
      },
      {
        name: "Done",
        value: completedTasks,
        color: "#22C55E",
      },
    ];

    const priorityBreakdown = [
      {
        name: "Mayday",
        count: filteredTasks.filter((t) => t.priority === "MAYDAY").length,
        open: filteredTasks.filter(
          (t) => t.priority === "MAYDAY" && t.status !== "DONE"
        ).length,
        color: "#B91C1C",
      },
      {
        name: "Urgent",
        count: filteredTasks.filter((t) => t.priority === "URGENT").length,
        open: filteredTasks.filter(
          (t) => t.priority === "URGENT" && t.status !== "DONE"
        ).length,
        color: "#EF4444",
      },
      {
        name: "High",
        count: filteredTasks.filter((t) => t.priority === "HIGH").length,
        open: filteredTasks.filter(
          (t) => t.priority === "HIGH" && t.status !== "DONE"
        ).length,
        color: "#E29763",
      },
      {
        name: "Medium",
        count: filteredTasks.filter((t) => t.priority === "MEDIUM").length,
        open: filteredTasks.filter(
          (t) => t.priority === "MEDIUM" && t.status !== "DONE"
        ).length,
        color: "#3B82F6",
      },
      {
        name: "Low",
        count: filteredTasks.filter((t) => t.priority === "LOW").length,
        open: filteredTasks.filter(
          (t) => t.priority === "LOW" && t.status !== "DONE"
        ).length,
        color: "#94A3B8",
      },
    ];

    const filteredUsers = dataset.users.filter((u) => {
      if (departmentId !== "ALL" && u.departmentId !== departmentId)
        return false;
      if (employeeId !== "ALL" && u.id !== employeeId) return false;
      return true;
    });

    const workloadData = filteredUsers
      .map((u) => {
        const userTasks = filteredTasks.filter((t) => t.assigneeId === u.id);
        const completed = userTasks.filter((t) => t.status === "DONE").length;
        const overdue = userTasks.filter(isOverdue).length;
        const active = userTasks.length - completed;
        return {
          id: u.id,
          name: u.name.split(" ")[0],
          fullName: u.name,
          avatarUrl: u.avatarUrl ?? null,
          department:
            (u.departmentId && departmentNameMap.get(u.departmentId)) ||
            "General",
          total: userTasks.length,
          active,
          completed,
          overdue,
        };
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 12);

    const filteredDepartments =
      departmentId === "ALL"
        ? dataset.departments
        : dataset.departments.filter((d) => d.id === departmentId);

    const departmentStats = filteredDepartments.map((d) => {
      const deptUsers = filteredUsers.filter((u) => u.departmentId === d.id);
      const deptUserIds = new Set(deptUsers.map((u) => u.id));
      const deptTasks = filteredTasks.filter(
        (t) => t.assigneeId && deptUserIds.has(t.assigneeId)
      );
      const assigned = deptTasks.length;
      const completed = deptTasks.filter((t) => t.status === "DONE").length;
      return {
        id: d.id,
        name: d.name,
        members: deptUsers.length,
        assigned,
        completed,
        rate: assigned > 0 ? Math.round((completed / assigned) * 100) : 0,
      };
    });

    const filteredProjects =
      projectId === "ALL"
        ? dataset.projects
        : dataset.projects.filter((p) => p.id === projectId);

    const projectScorecard = filteredProjects.map((p) => {
      const projTasks = filteredTasks.filter((t) => t.projectId === p.id);
      const total = projTasks.length;
      const completed = projTasks.filter((t) => t.status === "DONE").length;
      const overdue = projTasks.filter(isOverdue).length;
      return {
        ...p,
        totalTasks: total,
        completedTasks: completed,
        overdueTasks: overdue,
        progress: total > 0 ? Math.round((completed / total) * 100) : 0,
      };
    });

    return {
      summary: {
        totalTasks,
        completedTasks,
        overdueTasks,
        completionRate:
          totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
        onTimeRate,
        totalProjects: filteredProjects.length,
        activeEmployees: filteredUsers.length,
      },
      velocitySeries,
      velocityCreatedTotal,
      velocityCompletedTotal,
      statusBreakdown,
      priorityBreakdown,
      workloadData,
      departmentStats,
      projectScorecard,
    };
  }, [
    dataset,
    dateRange,
    projectId,
    departmentId,
    employeeId,
    priority,
    status,
    userDepartmentMap,
    departmentNameMap,
  ]);

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; onClear: () => void }[] = [];
    if (projectId !== "ALL") {
      const p = dataset.projects.find((x) => x.id === projectId);
      if (p)
        chips.push({
          key: "project",
          label: `Project: ${p.name}`,
          onClear: () => setProjectId("ALL"),
        });
    }
    if (departmentId !== "ALL") {
      const d = dataset.departments.find((x) => x.id === departmentId);
      if (d)
        chips.push({
          key: "department",
          label: `Dept: ${d.name}`,
          onClear: () => setDepartmentId("ALL"),
        });
    }
    if (employeeId !== "ALL") {
      const u = dataset.users.find((x) => x.id === employeeId);
      if (u)
        chips.push({
          key: "employee",
          label: `Member: ${u.name}`,
          onClear: () => setEmployeeId("ALL"),
        });
    }
    if (priority !== "ALL") {
      chips.push({
        key: "priority",
        label: `Priority: ${priority}`,
        onClear: () => setPriority("ALL"),
      });
    }
    if (status !== "ALL") {
      chips.push({
        key: "status",
        label: `Status: ${status.replace(/_/g, " ")}`,
        onClear: () => setStatus("ALL"),
      });
    }
    return chips;
  }, [projectId, departmentId, employeeId, priority, status, dataset]);

  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (dateRange !== "ALL") {
      parts.push(
        DATE_RANGE_OPTIONS.find((o) => o.value === dateRange)?.label ||
          dateRange
      );
    }
    for (const c of activeFilterChips) parts.push(c.label);
    return parts.length > 0 ? parts.join(" · ") : "All Workspace Data";
  }, [dateRange, activeFilterChips]);

  const exportCSV = () => {
    const headers = [
      "Project Code",
      "Project Name",
      "Status",
      "Manager",
      "Total Tasks",
      "Completed Tasks",
      "Overdue Tasks",
      "Progress (%)",
    ];
    const rows = data.projectScorecard.map((p) => [
      p.code,
      `"${p.name.replace(/"/g, '""')}"`,
      p.status,
      `"${p.managerName.replace(/"/g, '""')}"`,
      p.totalTasks,
      p.completedTasks,
      p.overdueTasks,
      p.progress,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `taskquay-work-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPDF = () => {
    const esc = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const generatedAt = new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    const projectRows = data.projectScorecard
      .map(
        (p) => `
        <tr>
          <td><strong>${esc(p.name)}</strong><br/><span class="muted">${esc(p.code)}</span></td>
          <td>${esc(p.status.replace(/_/g, " "))}</td>
          <td>${esc(p.managerName)}</td>
          <td class="num">${p.completedTasks}/${p.totalTasks}</td>
          <td class="num ${p.overdueTasks > 0 ? "danger" : ""}">${p.overdueTasks}</td>
          <td class="num"><strong>${p.progress}%</strong></td>
        </tr>`
      )
      .join("");

    const deptRows = data.departmentStats
      .map(
        (d) => `
        <tr>
          <td><strong>${esc(d.name)}</strong></td>
          <td class="num">${d.members}</td>
          <td class="num">${d.completed}/${d.assigned}</td>
          <td class="num"><strong>${d.rate}%</strong></td>
        </tr>`
      )
      .join("");

    const workloadRows = data.workloadData
      .map(
        (w) => `
        <tr>
          <td><strong>${esc(w.fullName)}</strong></td>
          <td class="num">${w.active}</td>
          <td class="num">${w.completed}</td>
          <td class="num ${w.overdue > 0 ? "danger" : ""}">${w.overdue}</td>
        </tr>`
      )
      .join("");

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Taskquay Management Report — ${generatedAt}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #20232B; margin: 0; font-size: 12px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #B55E27; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { font-size: 20px; font-weight: 700; color: #20232B; }
    .brand span { color: #B55E27; }
    .subtitle { font-size: 11px; color: #737987; margin-top: 2px; }
    .meta { text-align: right; font-size: 11px; color: #737987; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
    .kpi { border: 1px solid #EAECF0; border-radius: 8px; padding: 10px 12px; background: #FAFBFC; }
    .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #737987; font-weight: 600; }
    .kpi-val { font-size: 20px; font-weight: 700; margin-top: 4px; color: #20232B; }
    .kpi-sub { font-size: 10px; color: #737987; margin-top: 2px; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #525866; margin: 18px 0 8px; border-bottom: 1px solid #EAECF0; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 11.5px; }
    th { text-align: left; background: #F7F8FA; color: #525866; font-weight: 600; padding: 7px 8px; border-bottom: 1px solid #D9DEE7; font-size: 10.5px; text-transform: uppercase; }
    td { padding: 7px 8px; border-bottom: 1px solid #EAECF0; vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .muted { color: #737987; font-size: 10px; font-family: monospace; }
    .danger { color: #DC2626; font-weight: 600; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #EAECF0; font-size: 10px; color: #9CA3AF; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand"><span>Taskquay</span> · Executive Work Report</div>
      <div class="subtitle">Scope: ${esc(filterSummaryText)}</div>
    </div>
    <div class="meta">Generated on<br/><strong>${generatedAt}</strong></div>
  </div>

  <div class="kpis">
    <div class="kpi">
      <div class="kpi-label">Completion Rate</div>
      <div class="kpi-val">${data.summary.completionRate}%</div>
      <div class="kpi-sub">${data.summary.completedTasks} of ${data.summary.totalTasks} tasks done</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">On-Time Delivery</div>
      <div class="kpi-val" style="color:#16A34A;">${data.summary.onTimeRate}%</div>
      <div class="kpi-sub">Completed on or before due</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Overdue Tasks</div>
      <div class="kpi-val" style="color:#DC2626;">${data.summary.overdueTasks}</div>
      <div class="kpi-sub">Needs attention</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Active Workforce</div>
      <div class="kpi-val" style="color:#B55E27;">${data.summary.activeEmployees}</div>
      <div class="kpi-sub">Across ${data.summary.totalProjects} projects</div>
    </div>
  </div>

  <h2>Project Health Scorecard</h2>
  <table>
    <thead>
      <tr>
        <th>Project</th>
        <th>Status</th>
        <th>Manager</th>
        <th class="num">Tasks</th>
        <th class="num">Overdue</th>
        <th class="num">Progress</th>
      </tr>
    </thead>
    <tbody>${projectRows || '<tr><td colspan="6" class="muted">No projects tracked.</td></tr>'}</tbody>
  </table>

  <div class="two-col">
    <div>
      <h2>Department Performance</h2>
      <table>
        <thead>
          <tr>
            <th>Department</th>
            <th class="num">Members</th>
            <th class="num">Completed</th>
            <th class="num">Rate</th>
          </tr>
        </thead>
        <tbody>${deptRows || '<tr><td colspan="4" class="muted">No departments.</td></tr>'}</tbody>
      </table>
    </div>
    <div>
      <h2>Team Workload</h2>
      <table>
        <thead>
          <tr>
            <th>Member</th>
            <th class="num">Active</th>
            <th class="num">Done</th>
            <th class="num">Overdue</th>
          </tr>
        </thead>
        <tbody>${workloadRows || '<tr><td colspan="4" class="muted">No workload data.</td></tr>'}</tbody>
      </table>
    </div>
  </div>

  <div class="footer">
    <span>Taskquay · Work Management Platform</span>
    <span>Confidential — For Management Review</span>
  </div>
</body>
</html>`;

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    iframe.contentWindow.focus();
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    }, 150);
  };

  // Derived helpers for donut & bars
  const activeStageSlices = data.statusBreakdown.filter((s) => s.value > 0);
  const stageTotal = data.summary.totalTasks;
  const stagePieData =
    stageTotal > 0
      ? activeStageSlices
      : [{ name: "Empty", value: 1, color: "rgba(148, 163, 184, 0.25)" }];
  const hoveredStageItem = hoveredStage
    ? data.statusBreakdown.find((s) => s.name === hoveredStage) ?? null
    : null;

  const maxPriorityCount = Math.max(
    ...data.priorityBreakdown.map((p) => p.count),
    1
  );
  const maxWorkloadTotal = Math.max(
    ...data.workloadData.map((w) => w.total),
    1
  );
  const velocityYMax = Math.max(
    ...data.velocitySeries.map((v) => Math.max(v.created, v.completed)),
    0
  );

  return (
    <div className="space-y-6">
      {/* Page Header + Export Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#20232B] dark:text-[#F4F6FA]">
            Reports &amp; Analytics
          </h1>
          <p className="text-[13px] text-[#737987] dark:text-[#8E95A4] mt-0.5">
            Real-time delivery velocity, workload balance, and project health.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportCSV}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button size="sm" onClick={exportPDF}>
            <FileText className="h-3.5 w-3.5" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Compact Single-Row Command Filter Strip (replaces bulky 2-row filter slab) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Timeframe Segmented Control */}
        <div className="dm-well inline-flex flex-wrap items-center rounded-full border border-[#EAECF0] bg-[#EEF1F6] p-1 dark:border-white/[0.08]">
          {DATE_RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setDateRange(opt.value)}
              className={cn(
                "rounded-full px-3.5 py-1 text-xs font-medium transition-all",
                dateRange === opt.value
                  ? "dm-pill text-[#B55E27] dark:text-[#E8A677]"
                  : "text-[#737987] hover:text-[#20232B] dark:text-[#8E95A4] dark:hover:text-[#ECEEF2]"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Right: Active Scope Chips + Dimension Filter Popover */}
        <div className="flex flex-wrap items-center gap-2">
          {activeFilterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="dm-pill-accent inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3 opacity-75" />
            </button>
          ))}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-[#737987] hover:text-[#B55E27] dark:text-[#8E95A4] dark:hover:text-[#E8A677] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-full border px-4 text-xs font-medium transition-all",
                  dimensionFilterCount > 0
                    ? "dm-pill-accent"
                    : "dm-pill text-[#20232B] dark:text-[#ECEEF2]"
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filters</span>
                {dimensionFilterCount > 0 && (
                  <span className="font-semibold tabular-nums">
                    ({dimensionFilterCount})
                  </span>
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-[320px] sm:w-[360px] p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                  Filter Scope
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[11px] font-medium text-[#B55E27] hover:underline dark:text-[#E8A677]"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[#737987]">
                    Project
                  </span>
                  <Select value={projectId} onValueChange={setProjectId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="All Projects" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Projects</SelectItem>
                      {dataset.projects.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-[#737987]">
                      Department
                    </span>
                    <Select
                      value={departmentId}
                      onValueChange={(val) => {
                        setDepartmentId(val);
                        if (val !== "ALL" && employeeId !== "ALL") {
                          const selectedEmp = dataset.users.find(
                            (u) => u.id === employeeId
                          );
                          if (selectedEmp && selectedEmp.departmentId !== val) {
                            setEmployeeId("ALL");
                          }
                        }
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="All Depts" />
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

                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-[#737987]">
                      Member
                    </span>
                    <Select value={employeeId} onValueChange={setEmployeeId}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="All Members" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All Employees</SelectItem>
                        {availableUsers.map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-[#737987]">
                      Priority
                    </span>
                    <Select value={priority} onValueChange={setPriority}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="All Priorities" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All Priorities</SelectItem>
                        <SelectItem value="MAYDAY">Mayday</SelectItem>
                        <SelectItem value="URGENT">Urgent</SelectItem>
                        <SelectItem value="HIGH">High</SelectItem>
                        <SelectItem value="MEDIUM">Medium</SelectItem>
                        <SelectItem value="LOW">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-[#737987]">
                      Status
                    </span>
                    <Select
                      value={status}
                      onValueChange={(v) => setStatus(v as StatusFilter)}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="All Statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All Statuses</SelectItem>
                        <SelectItem value="TODO">To Do</SelectItem>
                        <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                        <SelectItem value="IN_REVIEW">In Review</SelectItem>
                        <SelectItem value="DONE">Done</SelectItem>
                        <SelectItem value="OVERDUE">Overdue Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Unified Open-Air Executive Telemetry Ribbon (replaces 4 separate KPI boxes) */}
      <div className="dm-card rounded-[24px] border border-[#EAECF0] bg-white px-6 py-5 dark:border-white/[0.08] dark:bg-[#13151A]">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-5 lg:gap-y-0 lg:divide-x lg:divide-[#EAECF0] dark:lg:divide-white/[0.07]">
          <div className="lg:pr-6">
            <div className="flex items-center gap-2">
              <span className="h-3.5 w-1 rounded-full bg-[#B55E27] dark:bg-[#E29763]" />
              <p className="text-xs font-medium text-[#737987] dark:text-[#8E95A4]">
                Completion Rate
              </p>
            </div>
            <p className="mt-2.5 text-[30px] font-bold leading-none tracking-tight tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
              {data.summary.completionRate}%
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#737987] dark:text-[#8E95A4]">
              {data.summary.completedTasks} of {data.summary.totalTasks} tasks
              done
            </p>
          </div>

          <div className="lg:px-6">
            <div className="flex items-center gap-2">
              <span className="h-3.5 w-1 rounded-full bg-[#22C55E]" />
              <p className="text-xs font-medium text-[#737987] dark:text-[#8E95A4]">
                On-Time Delivery
              </p>
            </div>
            <p className="mt-2.5 text-[30px] font-bold leading-none tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
              {data.summary.onTimeRate}%
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#737987] dark:text-[#8E95A4]">
              Completed on or before due
            </p>
          </div>

          <div className="lg:px-6">
            <div className="flex items-center gap-2">
              <span className="h-3.5 w-1 rounded-full bg-[#EF4444]" />
              <p className="text-xs font-medium text-[#737987] dark:text-[#8E95A4]">
                Overdue Tasks
              </p>
            </div>
            <p
              className={cn(
                "mt-2.5 text-[30px] font-bold leading-none tracking-tight tabular-nums",
                data.summary.overdueTasks > 0
                  ? "text-[#EF4444]"
                  : "text-[#20232B] dark:text-[#F4F6FA]"
              )}
            >
              {data.summary.overdueTasks}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#737987] dark:text-[#8E95A4]">
              {data.summary.overdueTasks > 0
                ? "Requiring immediate focus"
                : "All deadlines on track"}
            </p>
          </div>

          <div className="lg:pl-6">
            <div className="flex items-center gap-2">
              <span className="h-3.5 w-1 rounded-full bg-[#3B82F6]" />
              <p className="text-xs font-medium text-[#737987] dark:text-[#8E95A4]">
                Active Workforce
              </p>
            </div>
            <p className="mt-2.5 text-[30px] font-bold leading-none tracking-tight tabular-nums text-[#B55E27] dark:text-[#E8A677]">
              {data.summary.activeEmployees}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#737987] dark:text-[#8E95A4]">
              Across {data.summary.totalProjects}{" "}
              {data.summary.totalProjects === 1 ? "project" : "projects"}
            </p>
          </div>
        </div>
      </div>

      {/* Row 1: Delivery Velocity Trend + Stage / Priority Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Delivery Velocity Area/Bar Chart */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
            <div>
              <CardTitle>Delivery Velocity</CardTitle>
              <p className="text-xs text-[#737987] mt-0.5">
                Tasks created vs. completed across the selected window
              </p>
            </div>

            <div className="dm-well inline-flex items-center rounded-full border border-[#EAECF0] bg-[#EEF1F6] p-0.5 dark:border-white/[0.07]">
              <button
                type="button"
                onClick={() => setVelocityMode("area")}
                aria-label="Area chart view"
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full transition-all",
                  velocityMode === "area"
                    ? "dm-pill text-[#B55E27] dark:text-[#E8A677]"
                    : "text-[#737987] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:text-[#ECEEF2]"
                )}
              >
                <ChartArea className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setVelocityMode("bar")}
                aria-label="Bar chart view"
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full transition-all",
                  velocityMode === "bar"
                    ? "dm-pill text-[#B55E27] dark:text-[#E8A677]"
                    : "text-[#737987] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:text-[#ECEEF2]"
                )}
              >
                <ChartColumn className="h-3.5 w-3.5" />
              </button>
            </div>
          </CardHeader>

          <CardContent className="pt-2 space-y-4">
            {/* Open-air inline figures */}
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-2.5">
                <span className="h-7 w-1 rounded-full bg-[#E29763]" />
                <div>
                  <p className="text-[11px] font-medium text-[#737987] leading-none">
                    Created
                  </p>
                  <p className="mt-1 text-[17px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                    {data.velocityCreatedTotal}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="h-7 w-1 rounded-full bg-[#22C55E]" />
                <div>
                  <p className="text-[11px] font-medium text-[#737987] leading-none">
                    Completed
                  </p>
                  <p className="mt-1 text-[17px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                    {data.velocityCompletedTotal}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="h-7 w-px bg-[#EAECF0] dark:bg-white/[0.08]" />
                <div>
                  <p className="text-[11px] font-medium text-[#737987] leading-none">
                    Closure Ratio
                  </p>
                  <p className="mt-1 text-[17px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                    {data.velocityCreatedTotal > 0
                      ? Math.round(
                          (data.velocityCompletedTotal /
                            data.velocityCreatedTotal) *
                            100
                        )
                      : 0}
                    %
                  </p>
                </div>
              </div>
            </div>

            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {velocityMode === "area" ? (
                  <AreaChart
                    data={data.velocitySeries}
                    margin={{ top: 10, right: 10, left: -24, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="reportCreatedGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#E29763"
                          stopOpacity={0.34}
                        />
                        <stop
                          offset="100%"
                          stopColor="#E29763"
                          stopOpacity={0}
                        />
                      </linearGradient>
                      <linearGradient
                        id="reportCompletedGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#22C55E"
                          stopOpacity={0.32}
                        />
                        <stop
                          offset="100%"
                          stopColor="#22C55E"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 5"
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.16)"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                      tick={{ fontSize: 11, fill: "#7C8494" }}
                      dy={6}
                    />
                    <YAxis
                      allowDecimals={false}
                      domain={[0, Math.max(velocityYMax + 1, 3)]}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#7C8494" }}
                    />
                    <Tooltip
                      cursor={{
                        stroke: "rgba(226, 151, 99, 0.35)",
                        strokeWidth: 1.5,
                        strokeDasharray: "4 4",
                      }}
                      content={<GlassReportTooltip />}
                    />
                    <Area
                      type="monotone"
                      dataKey="created"
                      name="Created"
                      stroke="#E29763"
                      strokeWidth={2.5}
                      fill="url(#reportCreatedGrad)"
                      dot={false}
                      activeDot={{
                        r: 5,
                        fill: "#E29763",
                        stroke: "rgba(226, 151, 99, 0.35)",
                        strokeWidth: 5,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Completed"
                      stroke="#22C55E"
                      strokeWidth={2.5}
                      fill="url(#reportCompletedGrad)"
                      dot={false}
                      activeDot={{
                        r: 5,
                        fill: "#22C55E",
                        stroke: "rgba(34, 197, 94, 0.35)",
                        strokeWidth: 5,
                      }}
                    />
                  </AreaChart>
                ) : (
                  <BarChart
                    data={data.velocitySeries}
                    margin={{ top: 10, right: 10, left: -24, bottom: 0 }}
                    barGap={4}
                  >
                    <defs>
                      <linearGradient
                        id="reportCreatedBar"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#E9A878"
                          stopOpacity={0.95}
                        />
                        <stop
                          offset="100%"
                          stopColor="#B55E27"
                          stopOpacity={0.7}
                        />
                      </linearGradient>
                      <linearGradient
                        id="reportCompletedBar"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#34D399"
                          stopOpacity={0.95}
                        />
                        <stop
                          offset="100%"
                          stopColor="#16A34A"
                          stopOpacity={0.72}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 5"
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.16)"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                      tick={{ fontSize: 11, fill: "#7C8494" }}
                      dy={6}
                    />
                    <YAxis
                      allowDecimals={false}
                      domain={[0, Math.max(velocityYMax + 1, 3)]}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#7C8494" }}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(226, 151, 99, 0.08)", radius: 10 }}
                      content={<GlassReportTooltip />}
                    />
                    <Bar
                      dataKey="created"
                      name="Created"
                      fill="url(#reportCreatedBar)"
                      radius={[7, 7, 3, 3]}
                      maxBarSize={18}
                    />
                    <Bar
                      dataKey="completed"
                      name="Completed"
                      fill="url(#reportCompletedBar)"
                      radius={[7, 7, 3, 3]}
                      maxBarSize={18}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Stage & Priority Breakdown Switchable Panel */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
            <div>
              <CardTitle>Task Distribution</CardTitle>
              <p className="text-xs text-[#737987] mt-0.5">
                {breakdownTab === "stages"
                  ? "Filtered tasks grouped by workflow stage"
                  : "Urgency balance across filtered tasks"}
              </p>
            </div>

            <div className="dm-well inline-flex items-center rounded-full border border-[#EAECF0] bg-[#EEF1F6] p-0.5 text-[11px] dark:border-white/[0.07]">
              <button
                type="button"
                onClick={() => setBreakdownTab("stages")}
                className={cn(
                  "rounded-full px-2.5 py-1 font-medium transition-all",
                  breakdownTab === "stages"
                    ? "dm-pill text-[#20232B] dark:text-[#F4F6FA]"
                    : "text-[#737987] hover:text-[#20232B] dark:text-[#8B919E]"
                )}
              >
                Stages
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab("priority")}
                className={cn(
                  "rounded-full px-2.5 py-1 font-medium transition-all",
                  breakdownTab === "priority"
                    ? "dm-pill text-[#20232B] dark:text-[#F4F6FA]"
                    : "text-[#737987] hover:text-[#20232B] dark:text-[#8B919E]"
                )}
              >
                Priority
              </button>
            </div>
          </CardHeader>

          <CardContent className="pt-3">
            {breakdownTab === "stages" ? (
              <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
                <div className="relative h-[184px] w-[184px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stagePieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        startAngle={90}
                        endAngle={-270}
                        innerRadius={58}
                        outerRadius={78}
                        cornerRadius={activeStageSlices.length > 1 ? 8 : 0}
                        paddingAngle={activeStageSlices.length > 1 ? 4 : 0}
                        strokeWidth={0}
                        onMouseEnter={(_, idx) => {
                          if (stageTotal > 0 && stagePieData[idx]) {
                            setHoveredStage(stagePieData[idx].name);
                          }
                        }}
                        onMouseLeave={() => setHoveredStage(null)}
                      >
                        {stagePieData.map((entry, idx) => (
                          <Cell
                            key={idx}
                            fill={entry.color}
                            fillOpacity={
                              hoveredStage !== null &&
                              hoveredStage !== entry.name
                                ? 0.3
                                : 1
                            }
                            style={{
                              transition: "fill-opacity 180ms ease",
                              cursor: stageTotal > 0 ? "pointer" : "default",
                            }}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>

                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                    {hoveredStageItem ? (
                      <>
                        <span className="text-[22px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                          {stageTotal > 0
                            ? Math.round(
                                (hoveredStageItem.value / stageTotal) * 100
                              )
                            : 0}
                          %
                        </span>
                        <span className="mt-1 text-xs font-medium text-[#737987] truncate max-w-[92px]">
                          {hoveredStageItem.name}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[26px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                          {stageTotal}
                        </span>
                        <span className="mt-1 text-xs font-medium text-[#737987]">
                          {stageTotal === 1 ? "Task" : "Tasks"}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex-1 w-full space-y-3">
                  {data.statusBreakdown.map((item) => {
                    const pct =
                      stageTotal > 0
                        ? Math.round((item.value / stageTotal) * 100)
                        : 0;
                    const dimmed =
                      hoveredStage !== null && hoveredStage !== item.name;
                    return (
                      <div
                        key={item.name}
                        onMouseEnter={() => setHoveredStage(item.name)}
                        onMouseLeave={() => setHoveredStage(null)}
                        className={cn(
                          "transition-opacity duration-150 cursor-default",
                          dimmed ? "opacity-45" : "opacity-100"
                        )}
                      >
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="font-medium text-[#374151] dark:text-[#D5DAE4]">
                            {item.name}
                          </span>
                          <div className="flex items-baseline gap-2.5 tabular-nums">
                            <span className="font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                              {item.value}
                            </span>
                            <span className="w-8 text-right text-[11px] text-[#737987]">
                              {pct}%
                            </span>
                          </div>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6EBF2] dark:bg-white/[0.06]">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pct > 0 ? Math.max(pct, 6) : 0}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-4 py-1">
                {data.priorityBreakdown.map((item) => {
                  const pct =
                    data.summary.totalTasks > 0
                      ? Math.round((item.count / data.summary.totalTasks) * 100)
                      : 0;
                  const barWidth =
                    item.count > 0
                      ? Math.max((item.count / maxPriorityCount) * 100, 8)
                      : 0;

                  return (
                    <div key={item.name}>
                      <div className="flex items-baseline justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-1 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-medium text-[#20232B] dark:text-[#ECEEF2]">
                            {item.name}
                          </span>
                          {item.open > 0 && (
                            <span className="text-[11px] text-[#737987] dark:text-[#8E95A4]">
                              {item.open} open
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-2.5 tabular-nums">
                          <span className="font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                            {item.count}
                          </span>
                          <span className="w-8 text-right text-[11px] text-[#737987]">
                            {pct}%
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E6EBF2] dark:bg-white/[0.06]">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${barWidth}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Employee Workload + Department Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Employee Workload & Completion */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
            <div>
              <CardTitle>Employee Workload &amp; Completion</CardTitle>
              <p className="text-xs text-[#737987] mt-0.5">
                Done, active, and overdue load across team members
              </p>
            </div>

            <div className="dm-well inline-flex items-center rounded-full border border-[#EAECF0] bg-[#EEF1F6] p-0.5 text-[11px] dark:border-white/[0.07]">
              <button
                type="button"
                onClick={() => setWorkloadMode("bars")}
                className={cn(
                  "rounded-full px-2.5 py-1 font-medium transition-all",
                  workloadMode === "bars"
                    ? "dm-pill text-[#20232B] dark:text-[#F4F6FA]"
                    : "text-[#737987] hover:text-[#20232B] dark:text-[#8B919E]"
                )}
              >
                Roster
              </button>
              <button
                type="button"
                onClick={() => setWorkloadMode("chart")}
                className={cn(
                  "rounded-full px-2.5 py-1 font-medium transition-all",
                  workloadMode === "chart"
                    ? "dm-pill text-[#20232B] dark:text-[#F4F6FA]"
                    : "text-[#737987] hover:text-[#20232B] dark:text-[#8B919E]"
                )}
              >
                Chart
              </button>
            </div>
          </CardHeader>

          <CardContent className="pt-2">
            {data.workloadData.length === 0 ? (
              <div className="flex h-[240px] items-center justify-center text-xs text-[#737987]">
                No employee workload data matches the active filters.
              </div>
            ) : workloadMode === "bars" ? (
              <div className="space-y-4">
                <div className="flex items-center justify-end gap-4 text-[11px] text-[#737987]">
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-3 rounded-full bg-[#22C55E]" />
                    Completed
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-3 rounded-full bg-[#E29763]" />
                    Active
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-3 rounded-full bg-[#EF4444]" />
                    Overdue
                  </span>
                </div>

                <div className="divide-y divide-[#EAECF0]/70 dark:divide-white/[0.05]">
                  {data.workloadData.map((w) => {
                    const onTimeActive = Math.max(0, w.active - w.overdue);
                    const doneW = (w.completed / maxWorkloadTotal) * 100;
                    const activeW = (onTimeActive / maxWorkloadTotal) * 100;
                    const overdueW = (w.overdue / maxWorkloadTotal) * 100;
                    return (
                      <div
                        key={w.id}
                        className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0"
                      >
                        <UserAvatar
                          name={w.fullName}
                          avatarUrl={w.avatarUrl}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="flex items-baseline gap-2 min-w-0">
                              <span className="truncate text-[13px] font-medium text-[#20232B] dark:text-[#ECEEF2]">
                                {w.fullName}
                              </span>
                              <span className="hidden sm:inline truncate text-[11px] text-[#737987]">
                                {w.department}
                              </span>
                            </div>
                            <div className="flex items-baseline gap-2.5 text-[11.5px] shrink-0 tabular-nums">
                              <span className="font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                                {w.total} {w.total === 1 ? "task" : "tasks"}
                              </span>
                              {w.overdue > 0 && (
                                <span className="font-medium text-[#EF4444]">
                                  {w.overdue} overdue
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-[#E6EBF2] dark:bg-white/[0.06] gap-0.5">
                            {w.completed > 0 && (
                              <div
                                title={`${w.completed} completed`}
                                className="h-full rounded-full bg-[#22C55E] transition-all duration-500"
                                style={{ width: `${Math.max(doneW, 5)}%` }}
                              />
                            )}
                            {onTimeActive > 0 && (
                              <div
                                title={`${onTimeActive} active`}
                                className="h-full rounded-full bg-[#E29763] transition-all duration-500"
                                style={{ width: `${Math.max(activeW, 5)}%` }}
                              />
                            )}
                            {w.overdue > 0 && (
                              <div
                                title={`${w.overdue} overdue`}
                                className="h-full rounded-full bg-[#EF4444] transition-all duration-500"
                                style={{ width: `${Math.max(overdueW, 5)}%` }}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="h-[250px] w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.workloadData}
                    margin={{ top: 10, right: 12, left: -22, bottom: 0 }}
                    barGap={4}
                  >
                    <defs>
                      <linearGradient
                        id="wlActiveGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="0%" stopColor="#E9A878" />
                        <stop offset="100%" stopColor="#B55E27" />
                      </linearGradient>
                      <linearGradient
                        id="wlDoneGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="0%" stopColor="#34D399" />
                        <stop offset="100%" stopColor="#16A34A" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 5"
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.16)"
                    />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#7C8494" }}
                      dy={6}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#7C8494" }}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(226, 151, 99, 0.08)", radius: 10 }}
                      content={<GlassReportTooltip />}
                    />
                    <Bar
                      dataKey="active"
                      name="Active"
                      fill="url(#wlActiveGrad)"
                      radius={[7, 7, 3, 3]}
                      maxBarSize={24}
                    />
                    <Bar
                      dataKey="completed"
                      name="Completed"
                      fill="url(#wlDoneGrad)"
                      radius={[7, 7, 3, 3]}
                      maxBarSize={24}
                    />
                    <Bar
                      dataKey="overdue"
                      name="Overdue"
                      fill="#EF4444"
                      radius={[7, 7, 3, 3]}
                      maxBarSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Department Performance Visual Breakdown */}
        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle>Department Performance</CardTitle>
            <p className="text-xs text-[#737987] mt-0.5">
              Headcount and task closure rate by department
            </p>
          </CardHeader>
          <CardContent className="pt-2">
            {data.departmentStats.length === 0 ? (
              <div className="flex h-[220px] items-center justify-center text-xs text-[#737987]">
                No department data matches the active filters.
              </div>
            ) : (
              <div className="divide-y divide-[#EAECF0]/70 dark:divide-white/[0.05]">
                {data.departmentStats.map((dept) => (
                  <div key={dept.id} className="py-3.5 first:pt-1 last:pb-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-[#20232B] dark:text-[#F4F6FA]">
                          {dept.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#737987] dark:text-[#8E95A4]">
                          {dept.members}{" "}
                          {dept.members === 1 ? "member" : "members"} ·{" "}
                          {dept.completed}/{dept.assigned} completed
                        </p>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                        {dept.rate}%
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <Progress value={dept.rate} className="h-1.5" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Project Health Scorecard */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle>Project Health Scorecard</CardTitle>
            <p className="text-xs text-[#737987] mt-0.5">
              Comprehensive progress, ownership, and deadline risk across
              filtered projects
            </p>
          </div>
          <span className="text-xs font-medium tabular-nums text-[#737987]">
            {data.projectScorecard.length}{" "}
            {data.projectScorecard.length === 1 ? "project" : "projects"}
          </span>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto border-t border-[#EAECF0] dark:border-white/[0.08]">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-[#EAECF0] bg-[#F7F8FA]/80 dark:border-white/[0.07] dark:bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-[#737987]">
                  <th className="py-3 pl-6 pr-3">Project</th>
                  <th className="py-3 px-3">Manager</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Tasks</th>
                  <th className="py-3 px-3">Overdue</th>
                  <th className="py-3 pl-3 pr-6 w-[200px]">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] dark:divide-white/[0.06] text-[13px]">
                {data.projectScorecard.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-xs text-[#737987]"
                    >
                      No project data matches the active filters.
                    </td>
                  </tr>
                ) : (
                  data.projectScorecard.map((proj) => (
                    <tr
                      key={proj.id}
                      className="transition-colors hover:bg-[#F7F8FA]/80 dark:hover:bg-white/[0.025]"
                    >
                      <td className="py-3.5 pl-6 pr-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-4 w-1 shrink-0 rounded-full"
                            style={{ backgroundColor: proj.color }}
                          />
                          <span className="font-medium text-[#20232B] dark:text-[#F4F6FA]">
                            {proj.name}
                          </span>
                          <span className="font-mono text-[11px] text-[#9CA3AF]">
                            {proj.code}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-[#525866] dark:text-[#A8B0BE]">
                        {proj.managerName}
                      </td>
                      <td className="py-3.5 px-3">
                        <ProjectStatusBadge status={proj.status} />
                      </td>
                      <td className="py-3.5 px-3 text-xs tabular-nums text-[#525866] dark:text-[#A8B0BE]">
                        {proj.completedTasks}/{proj.totalTasks}
                      </td>
                      <td className="py-3.5 px-3 text-xs tabular-nums">
                        {proj.overdueTasks > 0 ? (
                          <span className="font-semibold text-[#EF4444]">
                            {proj.overdueTasks}
                          </span>
                        ) : (
                          <span className="text-[#9CA3AF]">0</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 pr-6">
                        <div className="flex items-center gap-3">
                          <Progress
                            value={proj.progress}
                            className="h-1.5 flex-1"
                          />
                          <span className="text-xs font-semibold tabular-nums text-[#20232B] dark:text-[#F4F6FA] w-9 text-right">
                            {proj.progress}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Row 4: Employee Streaks (Overall & Project-Basis Filter) */}
      <Card>
        <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
              <CardTitle>Employee Streaks</CardTitle>
              {effectiveStreakProjectId !== "ALL" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B55E27]/30 bg-[#FBF2EC] px-2.5 py-0.5 text-[11px] font-medium text-[#9E4F1E] dark:border-[#E29763]/35 dark:bg-[#E29763]/15 dark:text-[#E8A677]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        projectByIdMap.get(effectiveStreakProjectId)?.color ??
                        "#B55E27",
                    }}
                  />
                  {projectByIdMap.get(effectiveStreakProjectId)?.name ??
                    "Project"}
                </span>
              )}
            </div>
            <p className="text-xs text-[#737987] mt-0.5">
              Daily work consistency across all employees — filter by project to
              inspect project-basis streaks
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Employee Filter */}
            <Select
              value={effectiveStreakEmployeeId}
              onValueChange={(val) => {
                setStreakEmployeeId(val);
                if (employeeId !== "ALL" && val !== employeeId) {
                  setEmployeeId(val);
                }
              }}
            >
              <SelectTrigger className="h-8 w-[180px] text-xs">
                <SelectValue placeholder="All Employees" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Employees</SelectItem>
                {availableUsers.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Project-Basis Streak Filter */}
            <Select
              value={effectiveStreakProjectId}
              onValueChange={(val) => {
                setStreakProjectId(val);
                if (projectId !== "ALL" && val !== projectId) {
                  setProjectId(val);
                }
              }}
            >
              <SelectTrigger className="h-8 w-[195px] text-xs">
                <SelectValue placeholder="All Streaks (Overall)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Streaks (Overall)</SelectItem>
                {dataset.projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Quick Status Filter */}
            <div className="inline-flex items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-0.5 text-[11px] dark:border-white/[0.08] dark:bg-white/[0.04]">
              {(
                [
                  { value: "ALL", label: "All" },
                  { value: "ACTIVE", label: "Active" },
                  { value: "AT_RISK", label: "Log Today" },
                  { value: "INACTIVE", label: "0d" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStreakStatusFilter(opt.value)}
                  className={cn(
                    "rounded-full px-2.5 py-1 font-medium transition-colors",
                    streakStatusFilter === opt.value
                      ? "bg-white text-[#20232B] shadow-sm dark:bg-[#1E2128] dark:text-white"
                      : "text-[#737987] hover:text-[#20232B] dark:text-[#9FA6B5] dark:hover:text-white"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        {/* Compact Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#EAECF0] bg-[#FAFBFD] px-6 py-2.5 text-xs dark:border-white/[0.07] dark:bg-white/[0.015]">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <span className="text-[#737987] dark:text-[#9FA6B5]">
              Active Streaks:{" "}
              <strong className="font-semibold tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                {streakSummary.activeCount}/{streakRows.length}
              </strong>
            </span>
            <span className="text-[#737987] dark:text-[#9FA6B5]">
              Logged Today:{" "}
              <strong className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {streakSummary.loggedTodayCount}
              </strong>
            </span>
            <span className="text-[#737987] dark:text-[#9FA6B5]">
              Top Current Streak:{" "}
              <strong className="font-semibold tabular-nums text-[#B55E27] dark:text-[#E8A677]">
                {streakSummary.topStreak}d
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {streakLoading && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#737987]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Loading…
              </span>
            )}
            <span className="text-[11px] text-[#737987]">Rows:</span>
            <Select
              value={String(streakPageSize)}
              onValueChange={(v) => setStreakPageSize(Number(v))}
            >
              <SelectTrigger className="h-7 w-[68px] text-[11px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <CardContent className="p-0">
          <div className="overflow-x-auto border-t border-[#EAECF0] dark:border-white/[0.08]">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#EAECF0] bg-[#F7F8FA]/80 dark:border-white/[0.07] dark:bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-[#737987]">
                  <th className="py-3 pl-6 pr-3">Employee</th>
                  <th className="py-3 px-3">Current Streak</th>
                  <th className="py-3 px-3">Best</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Active Days</th>
                  <th className="py-3 px-3">7-Day Activity</th>
                  {effectiveStreakProjectId === "ALL" && (
                    <th className="py-3 pl-3 pr-6">Project Streaks</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] dark:divide-white/[0.06] text-[13px]">
                {streakLoading && streakRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={effectiveStreakProjectId === "ALL" ? 7 : 6}
                      className="py-10 text-center text-xs text-[#737987]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-[#B55E27]" />
                        Loading employee streaks…
                      </span>
                    </td>
                  </tr>
                ) : streakRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={effectiveStreakProjectId === "ALL" ? 7 : 6}
                      className="py-10 text-center text-xs text-[#737987]"
                    >
                      No employee streaks match the active filters.
                    </td>
                  </tr>
                ) : (
                  streakRows.map((row) => (
                    <tr
                      key={row.user.id}
                      className="transition-colors hover:bg-[#F7F8FA]/80 dark:hover:bg-white/[0.025]"
                    >
                      <td className="py-3 pl-6 pr-3">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            name={row.user.name}
                            avatarUrl={row.user.avatarUrl}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#20232B] dark:text-[#F4F6FA]">
                              {row.user.name}
                            </p>
                            <p className="truncate text-[11px] text-[#737987]">
                              {row.user.departmentName}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 font-semibold tabular-nums",
                            row.metrics.currentStreak > 0
                              ? "text-[#B55E27] dark:text-[#E8A677]"
                              : "text-[#9CA3AF]"
                          )}
                        >
                          <Flame className="h-3.5 w-3.5" />
                          {row.metrics.currentStreak}d
                        </span>
                      </td>

                      <td className="py-3 px-3 text-xs tabular-nums text-[#525866] dark:text-[#A8B0BE]">
                        <span className="inline-flex items-center gap-1">
                          <Trophy className="h-3 w-3 text-[#B55E27]/80 dark:text-[#E29763]/80" />
                          {row.metrics.longestStreak}d
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        {row.metrics.completedToday ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            Active today
                          </span>
                        ) : row.metrics.isTodayHoliday &&
                          row.metrics.currentStreak > 0 ? (
                          <span className="inline-flex items-center rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-400">
                            Holiday · Safe
                          </span>
                        ) : row.metrics.currentStreak > 0 ? (
                          <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                            Log today
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium text-[#737987] dark:bg-white/[0.06] dark:text-[#8E95A4]">
                            Inactive
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-xs tabular-nums text-[#525866] dark:text-[#A8B0BE]">
                        {row.metrics.totalActiveDays}d
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-end gap-1 h-5">
                          {row.metrics.last7Days.map((day) => (
                            <div
                              key={day.date}
                              title={`${day.date} (${day.label}): ${
                                day.active
                                  ? day.isHoliday
                                    ? `Active on ${day.holidayName || "Holiday"}`
                                    : "Active"
                                  : day.isHoliday
                                  ? `${day.holidayName || "Holiday"} (streak protected)`
                                  : "No activity"
                              }`}
                              className={cn(
                                "w-2 rounded-full transition-all",
                                day.active
                                  ? "h-5 bg-gradient-to-t from-[#B55E27] to-[#E29763]"
                                  : day.isHoliday
                                  ? "h-3 border border-dashed border-sky-400/60 bg-sky-500/20"
                                  : day.isToday
                                  ? "h-2.5 bg-[#B55E27]/25 dark:bg-[#E29763]/25"
                                  : "h-1.5 bg-[#E2E8F0] dark:bg-white/[0.10]"
                              )}
                            />
                          ))}
                        </div>
                      </td>

                      {effectiveStreakProjectId === "ALL" && (
                        <td className="py-3 pl-3 pr-6">
                          {row.topProjects.length === 0 ? (
                            <span className="text-xs text-[#9CA3AF]">—</span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {row.topProjects.map((proj) => (
                                <button
                                  key={proj.projectId}
                                  type="button"
                                  title={`Filter streaks by ${proj.name} (${proj.currentStreak}d current · ${proj.longestStreak}d best)`}
                                  onClick={() =>
                                    setStreakProjectId(proj.projectId)
                                  }
                                  className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-2 py-0.5 text-[10.5px] font-medium text-[#525866] transition-colors hover:border-[#B55E27]/40 hover:text-[#20232B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#A8B0BE] dark:hover:text-white"
                                >
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: proj.color }}
                                  />
                                  <span className="font-mono">{proj.code}</span>
                                  <span className="tabular-nums text-[#B55E27] dark:text-[#E8A677]">
                                    {proj.currentStreak}d
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {streakPagination.totalItems > 0 && (
            <div className="border-t border-[#EAECF0] px-4 py-3 dark:border-white/[0.07]">
              {streakPagination.totalPages > 1 ? (
                <PaginationBar
                  currentPage={streakPagination.page}
                  totalItems={streakPagination.totalItems}
                  pageSize={streakPagination.pageSize}
                  onPageChange={setStreakPage}
                  itemLabel="employees"
                  className="border-0 bg-transparent px-2 py-0"
                />
              ) : (
                <p className="px-2 text-xs text-[#737987]">
                  Showing{" "}
                  <strong className="text-[#20232B] dark:text-[#F4F6FA]">
                    {streakRows.length}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-[#20232B] dark:text-[#F4F6FA]">
                    {streakPagination.totalItems}
                  </strong>{" "}
                  {streakPagination.totalItems === 1 ? "employee" : "employees"}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
