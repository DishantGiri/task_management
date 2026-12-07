import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  Clock,
  LayeredAlertTriangle,
  LayeredCheckCircle,
  LayeredClock,
  LayeredFolder,
  LayeredListChecks,
  LayeredUsers,
  ShieldAlert,
} from "@/components/icons";
import { getCurrentUser } from "@/lib/permissions";
import { getDashboardData } from "@/lib/queries";
import { getUserWorkStreak } from "@/lib/queries/streak";
import { prisma } from "@/lib/prisma";
import { cn, formatCompactDate, isTaskOverdue } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { UserAvatar } from "@/components/ui/avatar";
import {
  PriorityBadge,
  ProjectStatusBadge,
  TaskStatusBadge,
} from "@/components/shared/badges";
import {
  DeliveryHealthGauge,
  TaskActivityChart,
  TaskStatusDonut,
  TeamWorkloadChart,
} from "@/components/dashboard/dashboard-charts";
import { RecentActivityCard } from "@/components/dashboard/recent-activity-card";
import { WorkStreakCard } from "@/components/dashboard/work-streak-card";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?reauth=1");

  const [data, workStreak, pendingApprovalCount, qaBypassedCount] =
    await Promise.all([
      getDashboardData(user),
      getUserWorkStreak(user.id),
      user.role === "ADMIN"
        ? prisma.user.count({
            where: { status: { in: ["PENDING", "INVITED"] } },
          })
        : Promise.resolve(0),
      user.role === "ADMIN"
        ? prisma.task.count({
            where: { qaBypassed: true, status: "DONE", parentId: null },
          })
        : Promise.resolve(0),
    ]);

  const isAdmin = user.role === "ADMIN";
  const isEmployee = user.role === "EMPLOYEE";

  const kpis = [
    ...(!isEmployee
      ? [
          {
            label: isAdmin ? "Employees" : "Members",
            value: data.stats.totalEmployees,
            icon: LayeredUsers,
            href: "/team",
            accent: "text-[#B55E27] dark:text-[#E8A677]",
          },
        ]
      : []),
    {
      label: isAdmin ? "Active Projects" : "Projects",
      value: data.stats.activeProjects,
      icon: LayeredFolder,
      href: "/projects",
      accent: "text-[#3B82F6]",
    },
    {
      label: isEmployee ? "My Tasks" : "Total Tasks",
      value: data.stats.totalTasks,
      icon: LayeredListChecks,
      href: isEmployee ? "/tasks?scope=mine" : "/tasks",
      accent: "text-[#B55E27] dark:text-[#E8A677]",
    },
    {
      label: "Completed",
      value: data.stats.completedTasks,
      icon: LayeredCheckCircle,
      href: isEmployee
        ? "/tasks?scope=mine&status=DONE"
        : "/tasks?status=DONE",
      accent: "text-[#16A34A]",
    },
    {
      label: "Pending",
      value: data.stats.pendingTasks,
      icon: LayeredClock,
      href: isEmployee ? "/tasks?scope=mine" : "/tasks",
      accent: "text-[#F59E0B]",
    },
    {
      label: "Overdue",
      value: data.stats.overdueTasks,
      icon: LayeredAlertTriangle,
      href: isEmployee ? "/tasks?scope=mine" : "/tasks",
      accent:
        data.stats.overdueTasks > 0
          ? "text-[#EF4444]"
          : "text-[#737987] dark:text-[#8E95A4]",
    },
  ];

  // Derived health metrics for the 3-Ring Delivery Gauge
  const totalTasks = data.stats.totalTasks;
  const completionRate = data.stats.completionRate;
  const onTimeRate =
    data.stats.pendingTasks > 0
      ? Math.round(
          ((data.stats.pendingTasks - data.stats.overdueTasks) /
            data.stats.pendingTasks) *
            100
        )
      : 100;
  const todoCount =
    data.statusDistribution.find((s) => s.name === "To Do")?.value ?? 0;
  const momentumRate =
    totalTasks > 0
      ? Math.round(((totalTasks - todoCount) / totalTasks) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Admin Alert Banner for Pending Google Logins On Hold */}
      {user.role === "ADMIN" && pendingApprovalCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs shadow-subtle">
          <div className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span className="text-[#20232B]">
              <strong>
                {pendingApprovalCount}{" "}
                {pendingApprovalCount === 1
                  ? "employee account is"
                  : "employee accounts are"}{" "}
                on hold
              </strong>{" "}
              awaiting your approval and role assignment after Google sign-in.
            </span>
          </div>
          <Link
            href="/team?status=PENDING"
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#20232B] px-3.5 text-xs font-medium text-white hover:bg-[#374151] shrink-0"
          >
            Review &amp; Assign Roles
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Admin Audit Alert Banner for Tickets Forcefully Marked Done Without QA */}
      {user.role === "ADMIN" && qaBypassedCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs shadow-subtle">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
            <span className="text-[#20232B]">
              <strong>
                {qaBypassedCount}{" "}
                {qaBypassedCount === 1 ? "ticket was" : "tickets were"}{" "}
                forcefully marked Done without QA / Testing
              </strong>{" "}
              by a Project Manager. Review to approve or send back to QA.
            </span>
          </div>
          <Link
            href="/tasks?flagged=1"
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-red-600 px-3.5 text-xs font-medium text-white hover:bg-red-700 shrink-0"
          >
            Review Flagged Tickets
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#20232B]">
            {isAdmin
              ? "Company Overview"
              : isEmployee
              ? "My Overview"
              : "Projects Overview"}
          </h1>
          <p className="text-[13px] text-[#737987] mt-0.5">
            Welcome back, {user.name.split(" ")[0]}.{" "}
            {isAdmin
              ? "Live delivery telemetry and team velocity across the workspace."
              : isEmployee
              ? "Your personal work velocity, progress, and upcoming deadlines."
              : "Live delivery telemetry across your assigned projects."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/tasks?scope=mine"
            data-kubai-trigger
            className="dm-pill inline-flex h-9 items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-4 text-xs font-medium text-[#20232B] hover:bg-[#F7F8FA] transition-all"
          >
            My Tasks
            <ArrowRight className="h-3.5 w-3.5 text-[#737987]" />
          </Link>
          {!isEmployee && (
            <Link
              href="/reports"
              className="dm-pill-accent inline-flex h-9 items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-4 text-xs font-medium text-[#20232B] hover:bg-[#F7F8FA] transition-all"
            >
              {isAdmin ? "Full Reports" : "Project Reports"}
            </Link>
          )}
        </div>
      </div>

      {/* Row 1: Hero Telemetry Bento — Open-Air Workspace Pulse + Work Streak */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Unified Workspace Pulse (open-air typography, zero nested sub-boxes) */}
        <div className="dm-card xl:col-span-7 flex flex-col justify-between rounded-[24px] border border-[#EAECF0] bg-white p-6 dark:border-white/[0.08] dark:bg-[#13151A]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-[#20232B] dark:text-[#F4F6FA]">
                Workspace Pulse
              </h2>
              <p className="text-xs text-[#737987] dark:text-[#8E95A4] mt-0.5">
                Live counts across projects, tasks, and delivery status
              </p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-[#B55E27] dark:text-[#E8A677]">
              {completionRate}% completed
            </span>
          </div>

          {/* Open-Air 3x2 Typographic Telemetry Grid (no boxes inside boxes, no truncated labels) */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5">
            {kpis.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <Link
                  key={kpi.label}
                  href={kpi.href}
                  data-kubai-trigger
                  className="group flex items-start gap-3 transition-opacity hover:opacity-90"
                >
                  <Icon
                    size={20}
                    className={cn("mt-0.5 h-5 w-5 shrink-0", kpi.accent)}
                  />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[26px] font-bold leading-none tracking-tight tabular-nums text-[#20232B] dark:text-[#F4F6FA] group-hover:text-[#B55E27] dark:group-hover:text-[#E8A677] transition-colors">
                        {kpi.value}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[12px] font-medium text-[#737987] dark:text-[#8E95A4]">
                      {kpi.label}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Clean Multi-Stage Flow Ribbon (no extra dot clutter) */}
          <div className="mt-6 pt-4 border-t border-[#EAECF0] dark:border-white/[0.07]">
            <div className="flex items-center justify-between text-[11.5px] mb-2">
              <span className="font-medium text-[#737987] dark:text-[#8E95A4]">
                Stage flow
              </span>
              <span className="font-medium tabular-nums text-[#525866] dark:text-[#A4ABB8]">
                {data.stats.completedTasks} done · {data.stats.pendingTasks} active
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#E6EBF2] dark:bg-white/[0.06] gap-0.5">
              {totalTasks > 0 ? (
                data.statusDistribution.map((stage) => {
                  const pct = (stage.value / totalTasks) * 100;
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={stage.name}
                      title={`${stage.name}: ${stage.value}`}
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: stage.color,
                      }}
                    />
                  );
                })
              ) : (
                <div className="h-full w-full rounded-full bg-[#D5DCE6]/50 dark:bg-white/[0.06]" />
              )}
            </div>
          </div>
        </div>

        {/* Daily Work Streak Card */}
        <WorkStreakCard streak={workStreak} className="xl:col-span-5" />
      </div>

      {/* Row 2: Primary Interactive Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle>Task Throughput &amp; Velocity</CardTitle>
            <p className="text-xs text-[#737987] mt-0.5">
              Daily tasks created vs. completed with interactive trend modes
            </p>
          </CardHeader>
          <CardContent className="pt-1">
            <TaskActivityChart
              data={data.trendData}
              data14Days={data.trend14Days}
            />
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle>Task Status Distribution</CardTitle>
            <p className="text-xs text-[#737987] mt-0.5">
              Hover any stage to inspect its share of total work
            </p>
          </CardHeader>
          <CardContent className="pt-2">
            <TaskStatusDonut data={data.statusDistribution} />
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Delivery Health 3-Ring Gauge + Project Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle>Delivery Health &amp; Priority</CardTitle>
            <p className="text-xs text-[#737987] mt-0.5">
              Completion, on-time score, and active workflow momentum
            </p>
          </CardHeader>
          <CardContent className="pt-2">
            <DeliveryHealthGauge
              completionRate={completionRate}
              onTimeRate={onTimeRate}
              momentumRate={momentumRate}
              priorities={data.priorityDistribution}
            />
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Project Progress</CardTitle>
              <p className="text-xs text-[#737987] mt-0.5">
                Completion health and active milestones across projects
              </p>
            </div>
            <Link
              href="/projects"
              className="text-xs font-medium text-[#B55E27] hover:text-[#9E4F1E] dark:text-[#E8A677]"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {data.projects.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-[#737987]">
                No projects yet. Create your first project to begin tracking.
              </p>
            ) : (
              <div className="divide-y divide-[#EAECF0] border-t border-[#EAECF0]">
                {data.projects.map((project) => (
                  <Link
                    key={project.id}
                    href={`/projects/${project.id}`}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-3.5 hover:bg-[#F7F8FA] transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: project.color }}
                        />
                        <span className="truncate text-[13px] font-medium text-[#20232B]">
                          {project.name}
                        </span>
                        <span className="font-mono text-[11px] text-[#9CA3AF]">
                          {project.code}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-3 text-[11.5px] text-[#737987]">
                        <span>Lead: {project.manager.name}</span>
                        <span>
                          {project.taskStats.completed}/
                          {project.taskStats.total} tasks
                        </span>
                        {project.taskStats.overdue > 0 && (
                          <span className="text-[#EF4444] font-medium">
                            {project.taskStats.overdue} overdue
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 sm:w-56 shrink-0">
                      <ProjectStatusBadge status={project.status} />
                      <div className="flex-1 min-w-[70px]">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-[#737987]">Progress</span>
                          <span className="font-semibold tabular-nums text-[#20232B]">
                            {project.taskStats.progress}%
                          </span>
                        </div>
                        <Progress value={project.taskStats.progress} />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 4: Team Workload Visual Bars + Upcoming Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {user.role !== "EMPLOYEE" && (
          <Card className="lg:col-span-6">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle>
                  {isAdmin ? "Team Workload" : "Project Team Workload"}
                </CardTitle>
                <p className="text-xs text-[#737987] mt-0.5">
                  Proportional distribution of done, active, and overdue tasks
                </p>
              </div>
              {isAdmin && (
                <Link
                  href="/team"
                  className="text-xs font-medium text-[#B55E27] hover:text-[#9E4F1E] dark:text-[#E8A677]"
                >
                  Manage team
                </Link>
              )}
            </CardHeader>
            <CardContent className="p-0 border-t border-[#EAECF0]">
              <TeamWorkloadChart members={data.workload} />
            </CardContent>
          </Card>
        )}

        {/* Upcoming Deadlines */}
        <Card className={user.role !== "EMPLOYEE" ? "lg:col-span-6" : "lg:col-span-12"}>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#B55E27] dark:text-[#E8A677]" />
              <div>
                <CardTitle>Upcoming Deadlines</CardTitle>
                <p className="text-xs text-[#737987] mt-0.5">
                  Soonest due and overdue items
                </p>
              </div>
            </div>
            <Link
              href="/calendar"
              className="text-xs font-medium text-[#B55E27] hover:text-[#9E4F1E] dark:text-[#E8A677]"
            >
              Calendar
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {data.upcomingTasks.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-[#737987]">
                No upcoming deadlines scheduled.
              </p>
            ) : (
              <div className="divide-y divide-[#EAECF0] border-t border-[#EAECF0]">
                {data.upcomingTasks.map((task) => {
                  const overdue = isTaskOverdue(task.dueDate, task.status);
                  return (
                    <Link
                      key={task.id}
                      href={`/tasks?taskId=${task.id}`}
                      className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-[#F7F8FA] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-[#737987]">
                            {task.taskKey}
                          </span>
                          <span className="truncate text-[13px] font-medium text-[#20232B]">
                            {task.title}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <TaskStatusBadge status={task.status} compact />
                          <PriorityBadge
                            priority={task.priority}
                            showLabel={false}
                          />
                          <span className="text-[11px] text-[#737987] truncate">
                            {task.project.name}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={cn(
                            "text-[11.5px] font-medium",
                            overdue ? "text-[#EF4444]" : "text-[#737987]"
                          )}
                        >
                          {formatCompactDate(task.dueDate)}
                        </span>
                        {task.assignee && (
                          <UserAvatar
                            name={task.assignee.name}
                            avatarUrl={task.assignee.avatarUrl}
                            size="xs"
                          />
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 5: Recent Activity Feed (Admin & Manager) */}
      {user.role !== "EMPLOYEE" && (
        <RecentActivityCard activities={data.recentActivities} />
      )}
    </div>
  );
}
