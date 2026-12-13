import { subDays } from "date-fns";
import { prisma } from "@/lib/prisma";

export interface WorkStreakDay {
  date: string; // YYYY-MM-DD
  label: string; // Mo, Tu, ...
  active: boolean;
  isToday: boolean;
  isHoliday: boolean;
  holidayName: string | null;
}

export interface StreakMetrics {
  currentStreak: number;
  longestStreak: number;
  completedToday: boolean;
  completedTodayCount: number;
  totalActiveDays: number;
  isTodayHoliday: boolean;
  todayHolidayName: string | null;
  last7Days: WorkStreakDay[];
}

export interface ProjectStreakItem extends StreakMetrics {
  projectId: string;
  projectCode: string;
  projectName: string;
  projectColor: string;
}

export interface UserWorkStreak extends StreakMetrics {
  projectStreaks: ProjectStreakItem[];
}

export interface EmployeeStreakReportItem {
  userId: string;
  overall: StreakMetrics;
  byProject: Record<string, StreakMetrics>;
}

const STREAK_ACTIVITY_ACTIONS = [
  "TASK_COMPLETED",
  "STATUS_CHANGED",
  "TASK_CREATED",
  "SUBTASK_CREATED",
  "COMMENT_ADDED",
  "COMMENT_REPLIED",
  "ATTACHMENT_UPLOADED",
  "LINK_ADDED",
];

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildDayMeta(now: Date, manualHolidays: Map<string, string>) {
  const dayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short" });
  const holidayMap = new Map<string, string>();
  const all366Keys: string[] = [];

  for (let offset = 0; offset <= 365; offset += 1) {
    const d = subDays(now, offset);
    const key = toLocalDateKey(d);
    all366Keys.push(key);
    if (manualHolidays.has(key)) {
      holidayMap.set(key, manualHolidays.get(key)!);
    } else if (d.getDay() === 6) {
      holidayMap.set(key, "Saturday Holiday");
    }
  }

  const last7Meta: Array<{
    date: string;
    label: string;
    isToday: boolean;
    isHoliday: boolean;
    holidayName: string | null;
  }> = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = subDays(now, offset);
    const key = toLocalDateKey(d);
    const holidayName = holidayMap.get(key) ?? null;
    last7Meta.push({
      date: key,
      label: dayFormatter.format(d).slice(0, 2),
      isToday: offset === 0,
      isHoliday: holidayName !== null,
      holidayName,
    });
  }

  const todayKey = all366Keys[0]!;
  return {
    todayKey,
    all366Keys,
    last7Meta,
    holidayMap,
    isTodayHoliday: holidayMap.has(todayKey),
    todayHolidayName: holidayMap.get(todayKey) ?? null,
  };
}

function computeStreakMetrics(
  dayCounts: Map<string, number>,
  meta: ReturnType<typeof buildDayMeta>
): StreakMetrics {
  const completedTodayCount = dayCounts.get(meta.todayKey) || 0;
  const completedToday = completedTodayCount > 0;

  // Start from today if active today, otherwise from yesterday so an active streak
  // isn't zeroed out before the user's first activity of the day.
  // Saturdays and manual office holidays bridge without breaking or inflating the streak.
  let currentStreak = 0;
  let cursorOffset = completedToday ? 0 : 1;

  while (cursorOffset <= 365) {
    const key = meta.all366Keys[cursorOffset]!;
    if (dayCounts.has(key)) {
      currentStreak += 1;
      cursorOffset += 1;
    } else if (meta.holidayMap.has(key)) {
      cursorOffset += 1;
    } else {
      break;
    }
  }

  // Compute longest streak over the past 365 days (preserving across holidays)
  let longestStreak = 0;
  let running = 0;
  for (let offset = 365; offset >= 0; offset -= 1) {
    const key = meta.all366Keys[offset]!;
    if (dayCounts.has(key)) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else if (meta.holidayMap.has(key)) {
      continue;
    } else {
      running = 0;
    }
  }

  const last7Days: WorkStreakDay[] = meta.last7Meta.map((d) => ({
    date: d.date,
    label: d.label,
    active: dayCounts.has(d.date),
    isToday: d.isToday,
    isHoliday: d.isHoliday,
    holidayName: d.holidayName,
  }));

  return {
    currentStreak,
    longestStreak,
    completedToday,
    completedTodayCount,
    totalActiveDays: dayCounts.size,
    isTodayHoliday: meta.isTodayHoliday,
    todayHolidayName: meta.todayHolidayName,
    last7Days,
  };
}

function incrementDay(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) || 0) + 1);
}

export async function getUserWorkStreak(
  userId: string
): Promise<UserWorkStreak> {
  const now = new Date();
  const lookbackStart = subDays(now, 365);

  const [completedTasks, completedPersonalTasks, completedLogs, officeHolidays] =
    await Promise.all([
      prisma.task.findMany({
        where: {
          status: "DONE",
          completedAt: { gte: lookbackStart },
          OR: [
            { assigneeId: userId },
            { collaborators: { some: { userId } } },
          ],
        },
        select: {
          completedAt: true,
          projectId: true,
        },
      }),
      prisma.personalTask.findMany({
        where: {
          userId,
          status: "DONE",
          completedAt: { gte: lookbackStart },
        },
        select: { completedAt: true },
      }),
      prisma.activityLog.findMany({
        where: {
          actorId: userId,
          createdAt: { gte: lookbackStart },
          action: { in: STREAK_ACTIVITY_ACTIONS },
        },
        select: {
          createdAt: true,
          projectId: true,
        },
      }),
      prisma.officeHoliday.findMany({
        where: {
          date: {
            gte: toLocalDateKey(lookbackStart),
            lte: toLocalDateKey(now),
          },
        },
        select: { date: true, name: true },
      }),
    ]);

  const manualHolidays = new Map(officeHolidays.map((h) => [h.date, h.name]));
  const meta = buildDayMeta(now, manualHolidays);

  const overallDayCounts = new Map<string, number>();
  const projectDayCounts = new Map<string, Map<string, number>>();

  const addProjectDay = (projectId: string | null, dateKey: string) => {
    if (!projectId) return;
    let map = projectDayCounts.get(projectId);
    if (!map) {
      map = new Map<string, number>();
      projectDayCounts.set(projectId, map);
    }
    incrementDay(map, dateKey);
  };

  for (const t of completedTasks) {
    if (!t.completedAt) continue;
    const key = toLocalDateKey(t.completedAt);
    incrementDay(overallDayCounts, key);
    addProjectDay(t.projectId, key);
  }

  for (const pt of completedPersonalTasks) {
    if (!pt.completedAt) continue;
    const key = toLocalDateKey(pt.completedAt);
    incrementDay(overallDayCounts, key);
  }

  for (const log of completedLogs) {
    const key = toLocalDateKey(log.createdAt);
    incrementDay(overallDayCounts, key);
    addProjectDay(log.projectId, key);
  }

  const activeProjectIds = Array.from(projectDayCounts.keys());
  const projects =
    activeProjectIds.length > 0
      ? await prisma.project.findMany({
          where: { id: { in: activeProjectIds } },
          select: { id: true, code: true, name: true, color: true },
        })
      : [];

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const projectStreaks: ProjectStreakItem[] = activeProjectIds
    .map((projectId) => {
      const proj = projectMap.get(projectId);
      if (!proj) return null;
      const metrics = computeStreakMetrics(projectDayCounts.get(projectId)!, meta);
      return {
        projectId: proj.id,
        projectCode: proj.code,
        projectName: proj.name,
        projectColor: proj.color,
        ...metrics,
      };
    })
    .filter((item): item is ProjectStreakItem => item !== null)
    .sort(
      (a, b) =>
        b.currentStreak - a.currentStreak ||
        b.longestStreak - a.longestStreak ||
        b.totalActiveDays - a.totalActiveDays ||
        a.projectName.localeCompare(b.projectName)
    );

  return {
    ...computeStreakMetrics(overallDayCounts, meta),
    projectStreaks,
  };
}

/**
 * Computes overall and per-project streaks for all scoped employees in Reports
 * using just 3 batched queries.
 */
export async function getEmployeesStreaksForReports(params: {
  userIds: string[];
  projectIds: string[] | null;
}): Promise<EmployeeStreakReportItem[]> {
  const { userIds, projectIds } = params;
  if (userIds.length === 0) return [];

  const now = new Date();
  const lookbackStart = subDays(now, 365);
  const userIdSet = new Set(userIds);
  const projectFilter = projectIds !== null ? { in: projectIds } : undefined;

  const [completedTasks, completedPersonalTasks, activityLogs, officeHolidays] =
    await Promise.all([
      prisma.task.findMany({
        where: {
          status: "DONE",
          completedAt: { gte: lookbackStart },
          ...(projectFilter ? { projectId: projectFilter } : {}),
          OR: [
            { assigneeId: { in: userIds } },
            { collaborators: { some: { userId: { in: userIds } } } },
          ],
        },
        select: {
          completedAt: true,
          projectId: true,
          assigneeId: true,
          collaborators: { select: { userId: true } },
        },
      }),
      prisma.personalTask.findMany({
        where: {
          userId: { in: userIds },
          status: "DONE",
          completedAt: { gte: lookbackStart },
        },
        select: {
          userId: true,
          completedAt: true,
        },
      }),
      prisma.activityLog.findMany({
        where: {
          actorId: { in: userIds },
          createdAt: { gte: lookbackStart },
          action: { in: STREAK_ACTIVITY_ACTIONS },
          ...(projectFilter ? { projectId: projectFilter } : {}),
        },
        select: {
          actorId: true,
          projectId: true,
          createdAt: true,
        },
      }),
      prisma.officeHoliday.findMany({
        where: {
          date: {
            gte: toLocalDateKey(lookbackStart),
            lte: toLocalDateKey(now),
          },
        },
        select: { date: true, name: true },
      }),
    ]);

  const manualHolidays = new Map(officeHolidays.map((h) => [h.date, h.name]));
  const meta = buildDayMeta(now, manualHolidays);

  const overallByUser = new Map<string, Map<string, number>>();
  const projectByUser = new Map<string, Map<string, Map<string, number>>>();

  const recordActivity = (
    uid: string,
    dateKey: string,
    projectId?: string | null
  ) => {
    if (!userIdSet.has(uid)) return;

    let overall = overallByUser.get(uid);
    if (!overall) {
      overall = new Map<string, number>();
      overallByUser.set(uid, overall);
    }
    incrementDay(overall, dateKey);

    if (projectId) {
      let userProjects = projectByUser.get(uid);
      if (!userProjects) {
        userProjects = new Map<string, Map<string, number>>();
        projectByUser.set(uid, userProjects);
      }
      let projDays = userProjects.get(projectId);
      if (!projDays) {
        projDays = new Map<string, number>();
        userProjects.set(projectId, projDays);
      }
      incrementDay(projDays, dateKey);
    }
  };

  for (const t of completedTasks) {
    if (!t.completedAt) continue;
    const key = toLocalDateKey(t.completedAt);
    const involved = new Set<string>();
    if (t.assigneeId) involved.add(t.assigneeId);
    for (const c of t.collaborators) involved.add(c.userId);
    for (const uid of involved) {
      recordActivity(uid, key, t.projectId);
    }
  }

  for (const pt of completedPersonalTasks) {
    if (!pt.completedAt) continue;
    recordActivity(pt.userId, toLocalDateKey(pt.completedAt), null);
  }

  for (const log of activityLogs) {
    if (!log.actorId) continue;
    recordActivity(log.actorId, toLocalDateKey(log.createdAt), log.projectId);
  }

  const emptyMap = new Map<string, number>();

  return userIds.map((uid) => {
    const overallMap = overallByUser.get(uid) ?? emptyMap;
    const userProjects = projectByUser.get(uid);
    const byProject: Record<string, StreakMetrics> = {};

    if (userProjects) {
      for (const [projectId, dayMap] of userProjects.entries()) {
        byProject[projectId] = computeStreakMetrics(dayMap, meta);
      }
    }

    return {
      userId: uid,
      overall: computeStreakMetrics(overallMap, meta),
      byProject,
    };
  });
}
