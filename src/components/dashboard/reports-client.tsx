"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Filter, RotateCcw } from "lucide-react";
import { Download, FileText } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

type DateRangeFilter = "ALL" | "7D" | "30D" | "90D" | "THIS_MONTH";
type StatusFilter = "ALL" | TaskStatus | "OVERDUE";

const DATE_RANGE_OPTIONS: { value: DateRangeFilter; label: string }[] = [
  { value: "ALL", label: "All Time" },
  { value: "7D", label: "7 Days" },
  { value: "30D", label: "30 Days" },
  { value: "90D", label: "90 Days" },
  { value: "THIS_MONTH", label: "This Month" },
];

export function ReportsClient({ dataset }: { dataset: ReportsDataset }) {
  const [dateRange, setDateRange] = useState<DateRangeFilter>("ALL");
  const [projectId, setProjectId] = useState<string>("ALL");
  const [departmentId, setDepartmentId] = useState<string>("ALL");
  const [employeeId, setEmployeeId] = useState<string>("ALL");
  const [priority, setPriority] = useState<string>("ALL");
  const [status, setStatus] = useState<StatusFilter>("ALL");

  const activeFilterCount = [
    dateRange !== "ALL",
    projectId !== "ALL",
    departmentId !== "ALL",
    employeeId !== "ALL",
    priority !== "ALL",
    status !== "ALL",
  ].filter(Boolean).length;

  const resetFilters = () => {
    setDateRange("ALL");
    setProjectId("ALL");
    setDepartmentId("ALL");
    setEmployeeId("ALL");
    setPriority("ALL");
    setStatus("ALL");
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
      t.status !== "DONE" && Boolean(t.dueDate && new Date(t.dueDate) < todayStart);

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
    const completedTasks = filteredTasks.filter((t) => t.status === "DONE").length;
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

    const priorityBreakdown = [
      {
        name: "Mayday",
        count: filteredTasks.filter((t) => t.priority === "MAYDAY").length,
        color: "#B91C1C",
      },
      {
        name: "Urgent",
        count: filteredTasks.filter((t) => t.priority === "URGENT").length,
        color: "#EF4444",
      },
      {
        name: "High",
        count: filteredTasks.filter((t) => t.priority === "HIGH").length,
        color: "#F59E0B",
      },
      {
        name: "Medium",
        count: filteredTasks.filter((t) => t.priority === "MEDIUM").length,
        color: "#3B82F6",
      },
      {
        name: "Low",
        count: filteredTasks.filter((t) => t.priority === "LOW").length,
        color: "#94A3B8",
      },
    ];

    const filteredUsers = dataset.users.filter((u) => {
      if (departmentId !== "ALL" && u.departmentId !== departmentId) return false;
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
  ]);

  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (dateRange !== "ALL") {
      parts.push(
        DATE_RANGE_OPTIONS.find((o) => o.value === dateRange)?.label || dateRange
      );
    }
    if (projectId !== "ALL") {
      const p = dataset.projects.find((x) => x.id === projectId);
      if (p) parts.push(`Project: ${p.name}`);
    }
    if (departmentId !== "ALL") {
      const d = dataset.departments.find((x) => x.id === departmentId);
      if (d) parts.push(`Dept: ${d.name}`);
    }
    if (employeeId !== "ALL") {
      const u = dataset.users.find((x) => x.id === employeeId);
      if (u) parts.push(`Member: ${u.name}`);
    }
    if (priority !== "ALL") parts.push(`Priority: ${priority}`);
    if (status !== "ALL") parts.push(`Status: ${status.replace(/_/g, " ")}`);
    return parts.length > 0 ? parts.join(" · ") : "All Workspace Data";
  }, [
    dateRange,
    projectId,
    departmentId,
    employeeId,
    priority,
    status,
    dataset,
  ]);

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
    a.download = `lakshya-work-report-${new Date().toISOString().slice(0, 10)}.csv`;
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
  <title>Lakshya Management Report — ${generatedAt}</title>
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
      <div class="brand"><span>Lakshya</span> · Executive Work Report</div>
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
    <span>Lakshya · Powered by Fishtail Infosolutions</span>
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#20232B] dark:text-[#F4F6FA]">
            Reports &amp; Analytics
          </h1>
          <p className="text-[13px] text-[#737987] dark:text-[#9CA3AF] mt-0.5">
            Real-time company delivery metrics, workload distribution, and project health.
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

      {/* Analytics Filter Bar */}
      <div className="dm-card rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-subtle dark:border-white/[0.08] dark:bg-[#13151A] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
            <span className="text-xs font-semibold text-[#20232B] dark:text-[#F4F6FA]">
              Performance Filters
            </span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-[#FBF2EC] px-2 py-0.5 text-[10.5px] font-semibold text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#E29763]">
                {activeFilterCount} active
              </span>
            )}
          </div>

          {/* Time Period Segmented Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex flex-wrap items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#0E1015]">
              {DATE_RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDateRange(opt.value)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                    dateRange === opt.value
                      ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                      : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF] dark:hover:text-[#F4F6FA]"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {activeFilterCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-7 gap-1 rounded-full px-2.5 text-[11.5px] text-[#737987] hover:text-[#B55E27] dark:hover:text-[#E29763]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {/* Dimension Dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {/* Project Filter */}
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All Projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Projects</SelectItem>
              {dataset.projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate">{p.name}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Department Filter */}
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

          {/* Employee Filter */}
          <Select value={employeeId} onValueChange={setEmployeeId}>
            <SelectTrigger className="h-9 text-xs">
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

          {/* Priority Filter */}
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

          {/* Status Filter */}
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

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="dm-card rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-subtle dark:border-white/[0.08] dark:bg-[#13151A]">
          <p className="text-xs font-medium text-[#737987]">Completion Rate</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
            {data.summary.completionRate}%
          </p>
          <p className="mt-1 text-[11px] text-[#737987]">
            {data.summary.completedTasks} of {data.summary.totalTasks} tasks done
          </p>
        </div>
        <div className="dm-card rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-subtle dark:border-white/[0.08] dark:bg-[#13151A]">
          <p className="text-xs font-medium text-[#737987]">On-Time Delivery</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#16A34A]">
            {data.summary.onTimeRate}%
          </p>
          <p className="mt-1 text-[11px] text-[#737987]">
            Completed on or before due date
          </p>
        </div>
        <div className="dm-card rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-subtle dark:border-white/[0.08] dark:bg-[#13151A]">
          <p className="text-xs font-medium text-[#737987]">Overdue Tasks</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#EF4444]">
            {data.summary.overdueTasks}
          </p>
          <p className="mt-1 text-[11px] text-[#737987]">
            Requiring immediate attention
          </p>
        </div>
        <div className="dm-card rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-subtle dark:border-white/[0.08] dark:bg-[#13151A]">
          <p className="text-xs font-medium text-[#737987]">Active Workforce</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#B55E27] dark:text-[#E29763]">
            {data.summary.activeEmployees}
          </p>
          <p className="mt-1 text-[11px] text-[#737987]">
            Across {data.summary.totalProjects} tracked projects
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle>Employee Workload &amp; Completion</CardTitle>
            <p className="text-xs text-[#737987]">
              Active vs. completed tasks per team member
            </p>
          </CardHeader>
          <CardContent>
            {data.workloadData.length === 0 ? (
              <div className="flex h-[260px] items-center justify-center text-xs text-[#737987]">
                No employee workload data matches the active filters.
              </div>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.workloadData}
                    margin={{ top: 10, right: 12, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#EAECF0"
                    />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#737987" }}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#737987" }}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(181, 94, 39, 0.06)" }}
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #EAECF0",
                        borderRadius: "10px",
                        fontSize: "12px",
                        color: "#20232B",
                      }}
                    />
                    <Bar
                      dataKey="active"
                      name="Active"
                      fill="#B55E27"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                    <Bar
                      dataKey="completed"
                      name="Completed"
                      fill="#16A34A"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                    <Bar
                      dataKey="overdue"
                      name="Overdue"
                      fill="#EF4444"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle>Tasks by Priority</CardTitle>
            <p className="text-xs text-[#737987]">
              Urgency distribution across filtered tasks
            </p>
          </CardHeader>
          <CardContent>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.priorityBreakdown}
                  layout="vertical"
                  margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="#EAECF0"
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#737987" }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    width={64}
                    tick={{ fontSize: 11.5, fill: "#737987" }}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(181, 94, 39, 0.06)" }}
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #EAECF0",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#20232B",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Tasks"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={24}
                  >
                    {data.priorityBreakdown.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Department Performance */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Department Performance</CardTitle>
          <p className="text-xs text-[#737987]">
            Headcount and task throughput grouped by company department
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto border-t border-[#EAECF0] dark:border-white/[0.08]">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#EAECF0] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#101217] text-[11px] font-semibold uppercase tracking-wider text-[#737987]">
                  <th className="py-2.5 pl-5 pr-3">Department</th>
                  <th className="py-2.5 px-3">Employees</th>
                  <th className="py-2.5 px-3">Assigned Tasks</th>
                  <th className="py-2.5 px-3">Completed</th>
                  <th className="py-2.5 pl-3 pr-5 w-[200px]">Completion Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] dark:divide-white/[0.07] text-[13px]">
                {data.departmentStats.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-xs text-[#737987]"
                    >
                      No department data matches the active filters.
                    </td>
                  </tr>
                ) : (
                  data.departmentStats.map((dept) => (
                    <tr
                      key={dept.id}
                      className="hover:bg-[#F7F8FA]/80 dark:hover:bg-white/[0.03]"
                    >
                      <td className="py-3 pl-5 pr-3 font-medium text-[#20232B] dark:text-[#F4F6FA]">
                        {dept.name}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#525866] dark:text-[#A8B0BE]">
                        {dept.members}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#525866] dark:text-[#A8B0BE]">
                        {dept.assigned}
                      </td>
                      <td className="py-3 px-3 text-xs font-medium text-[#16A34A]">
                        {dept.completed}
                      </td>
                      <td className="py-3 pl-3 pr-5">
                        <div className="flex items-center gap-2.5">
                          <Progress value={dept.rate} className="h-1.5 flex-1" />
                          <span className="text-xs font-medium tabular-nums text-[#20232B] dark:text-[#F4F6FA] w-9 text-right">
                            {dept.rate}%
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

      {/* Project Health Scorecard */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Project Health Scorecard</CardTitle>
          <p className="text-xs text-[#737987]">
            Comprehensive summary of project progress and overdue risks
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto border-t border-[#EAECF0] dark:border-white/[0.08]">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-[#EAECF0] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#101217] text-[11px] font-semibold uppercase tracking-wider text-[#737987]">
                  <th className="py-2.5 pl-5 pr-3">Project</th>
                  <th className="py-2.5 px-3">Manager</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Tasks</th>
                  <th className="py-2.5 px-3">Overdue</th>
                  <th className="py-2.5 pl-3 pr-5 w-[180px]">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] dark:divide-white/[0.07] text-[13px]">
                {data.projectScorecard.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-xs text-[#737987]"
                    >
                      No project data matches the active filters.
                    </td>
                  </tr>
                ) : (
                  data.projectScorecard.map((proj) => (
                    <tr
                      key={proj.id}
                      className="hover:bg-[#F7F8FA]/80 dark:hover:bg-white/[0.03]"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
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
                      <td className="py-3 px-3 text-xs text-[#525866] dark:text-[#A8B0BE]">
                        {proj.managerName}
                      </td>
                      <td className="py-3 px-3">
                        <ProjectStatusBadge status={proj.status} />
                      </td>
                      <td className="py-3 px-3 text-xs text-[#525866] dark:text-[#A8B0BE]">
                        {proj.completedTasks}/{proj.totalTasks}
                      </td>
                      <td className="py-3 px-3 text-xs">
                        {proj.overdueTasks > 0 ? (
                          <span className="font-semibold text-[#EF4444]">
                            {proj.overdueTasks}
                          </span>
                        ) : (
                          <span className="text-[#9CA3AF]">0</span>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-5">
                        <div className="flex items-center gap-2">
                          <Progress value={proj.progress} className="h-1.5 flex-1" />
                          <span className="text-xs font-medium tabular-nums text-[#20232B] dark:text-[#F4F6FA] w-9 text-right">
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
    </div>
  );
}
