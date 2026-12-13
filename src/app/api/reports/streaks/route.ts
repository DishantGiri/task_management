import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAccessibleProjectIds, getCurrentUser } from "@/lib/permissions";
import {
  getEmployeesStreaksForReports,
  type StreakMetrics,
} from "@/lib/queries/streak";

export const dynamic = "force-dynamic";

type StreakStatusFilter = "ALL" | "ACTIVE" | "AT_RISK" | "INACTIVE";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role === "EMPLOYEE") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
  const pageSize = Math.min(
    50,
    Math.max(5, parseInt(sp.get("pageSize") || "10", 10) || 10)
  );
  const projectId = sp.get("projectId") || "ALL";
  const employeeId = sp.get("employeeId") || "ALL";
  const departmentId = sp.get("departmentId") || "ALL";
  const rawStatus = (sp.get("status") || "ALL").toUpperCase();
  const statusFilter: StreakStatusFilter =
    rawStatus === "ACTIVE" ||
    rawStatus === "AT_RISK" ||
    rawStatus === "INACTIVE"
      ? rawStatus
      : "ALL";

  const isAdmin = user.role === "ADMIN";
  const accessibleProjectIds = await getAccessibleProjectIds(user);

  // If a manager requests a project they don't have access to, return empty cleanly
  if (
    projectId !== "ALL" &&
    accessibleProjectIds !== null &&
    !accessibleProjectIds.includes(projectId)
  ) {
    return NextResponse.json({
      items: [],
      pagination: { page: 1, pageSize, totalItems: 0, totalPages: 1 },
      summary: { activeCount: 0, loggedTodayCount: 0, topStreak: 0 },
    });
  }

  const projectFilter =
    accessibleProjectIds !== null ? { in: accessibleProjectIds } : undefined;

  const baseUserWhere = isAdmin
    ? { status: { not: "INACTIVE" as const } }
    : {
        status: "ACTIVE" as const,
        OR: [
          {
            projectMemberships: {
              some: { projectId: projectFilter ?? { in: [] } },
            },
          },
          {
            managedProjects: {
              some: { id: projectFilter ?? { in: [] } },
            },
          },
          {
            assignedTasks: {
              some: { projectId: projectFilter ?? { in: [] } },
            },
          },
        ],
      };

  const userWhere = {
    ...baseUserWhere,
    ...(departmentId !== "ALL" ? { departmentId } : {}),
    ...(employeeId !== "ALL" ? { id: employeeId } : {}),
  };

  // Scope project queries to either the selected project or all accessible projects
  const streakProjectScope: string[] | null =
    projectId !== "ALL" ? [projectId] : accessibleProjectIds;

  const projectsPromise = prisma.project.findMany({
    where:
      streakProjectScope !== null
        ? { id: { in: streakProjectScope } }
        : undefined,
    select: { id: true, code: true, name: true, color: true },
  });

  // Fast path: when status === "ALL", paginate users directly in the database
  // so streak aggregation only runs on at most `pageSize` users per request.
  if (statusFilter === "ALL") {
    const [totalItems, pageUsers, projects] = await Promise.all([
      prisma.user.count({ where: userWhere }),
      prisma.user.findMany({
        where: userWhere,
        orderBy: { name: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          departmentId: true,
          department: { select: { name: true } },
        },
      }),
      projectsPromise,
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(page, totalPages);

    const streaks = await getEmployeesStreaksForReports({
      userIds: pageUsers.map((u) => u.id),
      projectIds: streakProjectScope,
    });

    const streakMap = new Map(streaks.map((s) => [s.userId, s]));
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    const emptyLast7 =
      streaks[0]?.overall.last7Days.map((d) => ({ ...d, active: false })) ?? [];
    const emptyMetrics: StreakMetrics = {
      currentStreak: 0,
      longestStreak: 0,
      completedToday: false,
      completedTodayCount: 0,
      totalActiveDays: 0,
      isTodayHoliday: streaks[0]?.overall.isTodayHoliday ?? false,
      todayHolidayName: streaks[0]?.overall.todayHolidayName ?? null,
      last7Days: emptyLast7,
    };

    const items = pageUsers
      .map((u) => {
        const record = streakMap.get(u.id);
        const metrics =
          projectId === "ALL"
            ? record?.overall ?? emptyMetrics
            : record?.byProject[projectId] ?? emptyMetrics;

        const topProjects =
          projectId === "ALL" && record
            ? Object.entries(record.byProject)
                .map(([pid, m]) => {
                  const proj = projectMap.get(pid);
                  if (!proj) return null;
                  return {
                    projectId: pid,
                    code: proj.code,
                    name: proj.name,
                    color: proj.color,
                    currentStreak: m.currentStreak,
                    longestStreak: m.longestStreak,
                    totalActiveDays: m.totalActiveDays,
                  };
                })
                .filter((p): p is NonNullable<typeof p> => p !== null)
                .sort(
                  (a, b) =>
                    b.currentStreak - a.currentStreak ||
                    b.longestStreak - a.longestStreak ||
                    b.totalActiveDays - a.totalActiveDays
                )
                .slice(0, 3)
            : [];

        return {
          user: {
            id: u.id,
            name: u.name,
            avatarUrl: u.avatarUrl,
            departmentId: u.departmentId,
            departmentName: u.department?.name ?? "—",
          },
          metrics,
          topProjects,
        };
      })
      .sort(
        (a, b) =>
          b.metrics.currentStreak - a.metrics.currentStreak ||
          b.metrics.longestStreak - a.metrics.longestStreak ||
          b.metrics.totalActiveDays - a.metrics.totalActiveDays ||
          a.user.name.localeCompare(b.user.name)
      );

    let activeCount = 0;
    let loggedTodayCount = 0;
    let topStreak = 0;
    for (const item of items) {
      if (item.metrics.currentStreak > 0) activeCount += 1;
      if (item.metrics.completedToday) loggedTodayCount += 1;
      if (item.metrics.currentStreak > topStreak) {
        topStreak = item.metrics.currentStreak;
      }
    }

    return NextResponse.json({
      items,
      pagination: {
        page: safePage,
        pageSize,
        totalItems,
        totalPages,
      },
      summary: { activeCount, loggedTodayCount, topStreak },
    });
  }

  // Status-filtered path (ACTIVE / AT_RISK / INACTIVE): compute streaks for scoped users,
  // filter by status on the server, and return only the requested page slice.
  const [scopedUsers, projects] = await Promise.all([
    prisma.user.findMany({
      where: userWhere,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        departmentId: true,
        department: { select: { name: true } },
      },
    }),
    projectsPromise,
  ]);

  const streaks = await getEmployeesStreaksForReports({
    userIds: scopedUsers.map((u) => u.id),
    projectIds: streakProjectScope,
  });

  const streakMap = new Map(streaks.map((s) => [s.userId, s]));
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const emptyLast7 =
    streaks[0]?.overall.last7Days.map((d) => ({ ...d, active: false })) ?? [];
  const emptyMetrics: StreakMetrics = {
    currentStreak: 0,
    longestStreak: 0,
    completedToday: false,
    completedTodayCount: 0,
    totalActiveDays: 0,
    isTodayHoliday: streaks[0]?.overall.isTodayHoliday ?? false,
    todayHolidayName: streaks[0]?.overall.todayHolidayName ?? null,
    last7Days: emptyLast7,
  };

  const allMatching = scopedUsers
    .map((u) => {
      const record = streakMap.get(u.id);
      const metrics =
        projectId === "ALL"
          ? record?.overall ?? emptyMetrics
          : record?.byProject[projectId] ?? emptyMetrics;

      const topProjects =
        projectId === "ALL" && record
          ? Object.entries(record.byProject)
              .map(([pid, m]) => {
                const proj = projectMap.get(pid);
                if (!proj) return null;
                return {
                  projectId: pid,
                  code: proj.code,
                  name: proj.name,
                  color: proj.color,
                  currentStreak: m.currentStreak,
                  longestStreak: m.longestStreak,
                  totalActiveDays: m.totalActiveDays,
                };
              })
              .filter((p): p is NonNullable<typeof p> => p !== null)
              .sort(
                (a, b) =>
                  b.currentStreak - a.currentStreak ||
                  b.longestStreak - a.longestStreak ||
                  b.totalActiveDays - a.totalActiveDays
              )
              .slice(0, 3)
          : [];

      return {
        user: {
          id: u.id,
          name: u.name,
          avatarUrl: u.avatarUrl,
          departmentId: u.departmentId,
          departmentName: u.department?.name ?? "—",
        },
        metrics,
        topProjects,
      };
    })
    .filter((row) => {
      if (statusFilter === "ACTIVE") return row.metrics.currentStreak > 0;
      if (statusFilter === "AT_RISK") {
        return (
          row.metrics.currentStreak > 0 &&
          !row.metrics.completedToday &&
          !row.metrics.isTodayHoliday
        );
      }
      return row.metrics.currentStreak === 0;
    })
    .sort(
      (a, b) =>
        b.metrics.currentStreak - a.metrics.currentStreak ||
        b.metrics.longestStreak - a.metrics.longestStreak ||
        b.metrics.totalActiveDays - a.metrics.totalActiveDays ||
        a.user.name.localeCompare(b.user.name)
    );

  const totalItems = allMatching.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageItems = allMatching.slice(startIdx, startIdx + pageSize);

  let activeCount = 0;
  let loggedTodayCount = 0;
  let topStreak = 0;
  for (const item of allMatching) {
    if (item.metrics.currentStreak > 0) activeCount += 1;
    if (item.metrics.completedToday) loggedTodayCount += 1;
    if (item.metrics.currentStreak > topStreak) {
      topStreak = item.metrics.currentStreak;
    }
  }

  return NextResponse.json({
    items: pageItems,
    pagination: {
      page: safePage,
      pageSize,
      totalItems,
      totalPages,
    },
    summary: { activeCount, loggedTodayCount, topStreak },
  });
}
