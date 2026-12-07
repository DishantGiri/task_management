"use client";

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
import { Download, FileText } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ProjectStatusBadge } from "@/components/shared/badges";
import type { ProjectStatus } from "@prisma/client";

export interface ReportsData {
  summary: {
    totalTasks: number;
    completedTasks: number;
    overdueTasks: number;
    completionRate: number;
    onTimeRate: number;
    totalProjects: number;
    activeEmployees: number;
  };
  priorityBreakdown: { name: string; count: number; color: string }[];
  workloadData: {
    name: string;
    active: number;
    completed: number;
    overdue: number;
  }[];
  departmentStats: {
    name: string;
    members: number;
    assigned: number;
    completed: number;
    rate: number;
  }[];
  projectScorecard: {
    id: string;
    code: string;
    name: string;
    color: string;
    status: ProjectStatus;
    managerName: string;
    totalTasks: number;
    completedTasks: number;
    overdueTasks: number;
    progress: number;
  }[];
}

export function ReportsClient({ data }: { data: ReportsData }) {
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
    a.download = `meridian-work-report-${new Date().toISOString().slice(0, 10)}.csv`;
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
          <td><strong>${esc(w.name)}</strong></td>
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
      <div class="subtitle">Delivery metrics, project health scorecard, and team performance summary</div>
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
          <h1 className="text-[24px] font-semibold tracking-tight text-[#20232B]">
            Reports &amp; Analytics
          </h1>
          <p className="text-[13px] text-[#737987] mt-0.5">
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

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-[#EAECF0] bg-white p-4 shadow-subtle">
          <p className="text-xs font-medium text-[#737987]">Completion Rate</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#20232B]">
            {data.summary.completionRate}%
          </p>
          <p className="mt-1 text-[11px] text-[#737987]">
            {data.summary.completedTasks} of {data.summary.totalTasks} tasks done
          </p>
        </div>
        <div className="rounded-lg border border-[#EAECF0] bg-white p-4 shadow-subtle">
          <p className="text-xs font-medium text-[#737987]">On-Time Delivery</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#16A34A]">
            {data.summary.onTimeRate}%
          </p>
          <p className="mt-1 text-[11px] text-[#737987]">
            Completed on or before due date
          </p>
        </div>
        <div className="rounded-lg border border-[#EAECF0] bg-white p-4 shadow-subtle">
          <p className="text-xs font-medium text-[#737987]">Overdue Tasks</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#EF4444]">
            {data.summary.overdueTasks}
          </p>
          <p className="mt-1 text-[11px] text-[#737987]">
            Requiring immediate attention
          </p>
        </div>
        <div className="rounded-lg border border-[#EAECF0] bg-white p-4 shadow-subtle">
          <p className="text-xs font-medium text-[#737987]">Active Workforce</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#B55E27]">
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
                    cursor={{ fill: "#F7F8FA" }}
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #EAECF0",
                      borderRadius: "6px",
                      fontSize: "12px",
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
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle>Tasks by Priority</CardTitle>
            <p className="text-xs text-[#737987]">
              Urgency distribution across all open &amp; completed tasks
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
                    tick={{ fontSize: 11.5, fill: "#374151" }}
                  />
                  <Tooltip
                    cursor={{ fill: "#F7F8FA" }}
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #EAECF0",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Tasks" radius={[0, 4, 4, 0]} maxBarSize={24}>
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
          <div className="overflow-x-auto border-t border-[#EAECF0]">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#EAECF0] bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-wider text-[#737987]">
                  <th className="py-2.5 pl-5 pr-3">Department</th>
                  <th className="py-2.5 px-3">Employees</th>
                  <th className="py-2.5 px-3">Assigned Tasks</th>
                  <th className="py-2.5 px-3">Completed</th>
                  <th className="py-2.5 pl-3 pr-5 w-[200px]">Completion Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] text-[13px]">
                {data.departmentStats.map((dept) => (
                  <tr key={dept.name} className="hover:bg-[#F7F8FA]/80">
                    <td className="py-3 pl-5 pr-3 font-medium text-[#20232B]">
                      {dept.name}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#525866]">
                      {dept.members}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#525866]">
                      {dept.assigned}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-[#16A34A]">
                      {dept.completed}
                    </td>
                    <td className="py-3 pl-3 pr-5">
                      <div className="flex items-center gap-2.5">
                        <Progress value={dept.rate} className="h-1.5 flex-1" />
                        <span className="text-xs font-medium text-[#20232B] w-9 text-right">
                          {dept.rate}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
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
          <div className="overflow-x-auto border-t border-[#EAECF0]">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-[#EAECF0] bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-wider text-[#737987]">
                  <th className="py-2.5 pl-5 pr-3">Project</th>
                  <th className="py-2.5 px-3">Manager</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Tasks</th>
                  <th className="py-2.5 px-3">Overdue</th>
                  <th className="py-2.5 pl-3 pr-5 w-[180px]">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0] text-[13px]">
                {data.projectScorecard.map((proj) => (
                  <tr key={proj.id} className="hover:bg-[#F7F8FA]/80">
                    <td className="py-3 pl-5 pr-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: proj.color }}
                        />
                        <span className="font-medium text-[#20232B]">
                          {proj.name}
                        </span>
                        <span className="font-mono text-[11px] text-[#9CA3AF]">
                          {proj.code}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#525866]">
                      {proj.managerName}
                    </td>
                    <td className="py-3 px-3">
                      <ProjectStatusBadge status={proj.status} />
                    </td>
                    <td className="py-3 px-3 text-xs text-[#525866]">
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
                        <span className="text-xs font-medium text-[#20232B] w-9 text-right">
                          {proj.progress}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
