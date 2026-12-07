import { startOfMonth, startOfWeek, subDays } from "date-fns";
import { prisma } from "@/lib/prisma";
import type { Priority, Role } from "@prisma/client";

export type LeaderboardPeriod = "all" | "month" | "week";

export const XP_RULES = {
  PRIORITY_XP: {
    MAYDAY: 100,
    URGENT: 70,
    HIGH: 50,
    MEDIUM: 35,
    LOW: 20,
  } as Record<Priority, number>,
  SUBTASK_XP: 15,
  ON_TIME_BONUS: 20,
  COLLABORATION_XP: 15,
  COMMENT_XP: 5,
  COMMENT_XP_CAP: 150,
  STREAK_DAY_XP: 15,
  XP_PER_LEVEL: 250,
} as const;

export interface LevelInfo {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
}

export function getLevelInfo(totalXp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const level = Math.floor(safeXp / XP_RULES.XP_PER_LEVEL) + 1;
  const currentLevelXp = safeXp % XP_RULES.XP_PER_LEVEL;
  const nextLevelXp = XP_RULES.XP_PER_LEVEL;
  const progressPercent = Math.round((currentLevelXp / nextLevelXp) * 100);

  const title =
    level >= 20
      ? "Grandmaster"
      : level >= 15
      ? "Legend"
      : level >= 11
      ? "Vanguard"
      : level >= 8
      ? "Ace"
      : level >= 5
      ? "Specialist"
      : level >= 3
      ? "Builder"
      : level >= 2
      ? "Contributor"
      : "Starter";

  return { level, title, currentLevelXp, nextLevelXp, progressPercent };
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  designation: string | null;
  role: Role;
  departmentId: string | null;
  departmentName: string | null;
  xp: number;
  level: number;
  levelTitle: string;
  levelProgress: number;
  tasksCompleted: number;
  subtasksCompleted: number;
  maydayCompleted: number;
  onTimeRate: number;
  collaborationsCompleted: number;
  commentsCount: number;
  currentStreak: number;
  breakdown: {
    tasksXp: number;
    subtasksXp: number;
    onTimeXp: number;
    collabXp: number;
    commentsXp: number;
    streakXp: number;
  };
}

export interface LeaderboardDataset {
  periods: Record<LeaderboardPeriod, LeaderboardEntry[]>;
  departments: { id: string; name: string }[];
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function computeStreakFromDaySet(daySet: Set<string>, now: Date): number {
  const todayKey = toLocalDateKey(now);
  let streak = 0;
  let offset = daySet.has(todayKey) ? 0 : 1;
  while (offset <= 365) {
    if (daySet.has(toLocalDateKey(subDays(now, offset)))) {
      streak += 1;
      offset += 1;
    } else {
      break;
    }
  }
  return streak;
}

export async function getEmployeeLeaderboard(): Promise<LeaderboardDataset> {
  const now = new Date();
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const monthStart = startOfMonth(now);
  const streakLookback = subDays(now, 365);

  const [
    users,
    departments,
    completedTasks,
    completedCollaborations,
    comments,
    completedPersonalTasks,
    recentActivities,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        designation: true,
        role: true,
        departmentId: true,
        department: { select: { name: true } },
      },
    }),
    prisma.department.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.task.findMany({
      where: {
        status: "DONE",
        assigneeId: { not: null },
      },
      select: {
        assigneeId: true,
        parentId: true,
        priority: true,
        dueDate: true,
        completedAt: true,
        updatedAt: true,
      },
    }),
    prisma.taskAssignee.findMany({
      where: {
        task: { status: "DONE" },
      },
      select: {
        userId: true,
        task: {
          select: {
            assigneeId: true,
            completedAt: true,
            updatedAt: true,
          },
        },
      },
    }),
    prisma.comment.findMany({
      select: {
        authorId: true,
        createdAt: true,
      },
    }),
    prisma.personalTask.findMany({
      where: {
        status: "DONE",
        completedAt: { gte: streakLookback },
      },
      select: {
        userId: true,
        completedAt: true,
      },
    }),
    prisma.activityLog.findMany({
      where: {
        createdAt: { gte: streakLookback },
        action: {
          in: [
            "TASK_COMPLETED",
            "STATUS_CHANGED",
            "TASK_CREATED",
            "SUBTASK_CREATED",
            "COMMENT_ADDED",
            "COMMENT_REPLIED",
            "ATTACHMENT_UPLOADED",
          ],
        },
      },
      select: {
        actorId: true,
        createdAt: true,
      },
    }),
  ]);

  // Build per-user active day sets for current streak calculation
  const streakDaysByUser = new Map<string, Set<string>>();
  const addStreakDay = (userId: string, d: Date | null | undefined) => {
    if (!d || d < streakLookback) return;
    let set = streakDaysByUser.get(userId);
    if (!set) {
      set = new Set<string>();
      streakDaysByUser.set(userId, set);
    }
    set.add(toLocalDateKey(d));
  };

  for (const t of completedTasks) {
    if (t.assigneeId) addStreakDay(t.assigneeId, t.completedAt || t.updatedAt);
  }
  for (const c of completedCollaborations) {
    addStreakDay(c.userId, c.task.completedAt || c.task.updatedAt);
  }
  for (const pt of completedPersonalTasks) {
    addStreakDay(pt.userId, pt.completedAt);
  }
  for (const act of recentActivities) {
    addStreakDay(act.actorId, act.createdAt);
  }

  const streakByUser = new Map<string, number>();
  for (const u of users) {
    const days = streakDaysByUser.get(u.id);
    streakByUser.set(u.id, days ? computeStreakFromDaySet(days, now) : 0);
  }

  const buildPeriod = (since: Date | null): LeaderboardEntry[] => {
    const entries = users.map((u) => {
      let tasksCompleted = 0;
      let subtasksCompleted = 0;
      let maydayCompleted = 0;
      let withDueCount = 0;
      let onTimeCount = 0;
      let tasksXp = 0;
      let subtasksXp = 0;
      let onTimeXp = 0;

      for (const t of completedTasks) {
        if (t.assigneeId !== u.id) continue;
        const doneAt = t.completedAt || t.updatedAt;
        if (since && doneAt < since) continue;

        if (t.parentId) {
          subtasksCompleted += 1;
          subtasksXp += XP_RULES.SUBTASK_XP;
        } else {
          tasksCompleted += 1;
          tasksXp += XP_RULES.PRIORITY_XP[t.priority] ?? 35;
          if (t.priority === "MAYDAY") maydayCompleted += 1;
        }

        if (t.dueDate) {
          withDueCount += 1;
          if (doneAt <= t.dueDate) {
            onTimeCount += 1;
            onTimeXp += XP_RULES.ON_TIME_BONUS;
          }
        }
      }

      let collaborationsCompleted = 0;
      for (const c of completedCollaborations) {
        if (c.userId !== u.id || c.task.assigneeId === u.id) continue;
        const doneAt = c.task.completedAt || c.task.updatedAt;
        if (since && doneAt < since) continue;
        collaborationsCompleted += 1;
      }
      const collabXp = collaborationsCompleted * XP_RULES.COLLABORATION_XP;

      let commentsCount = 0;
      for (const cm of comments) {
        if (cm.authorId !== u.id) continue;
        if (since && cm.createdAt < since) continue;
        commentsCount += 1;
      }
      const commentsXp = Math.min(
        commentsCount * XP_RULES.COMMENT_XP,
        XP_RULES.COMMENT_XP_CAP
      );

      const currentStreak = streakByUser.get(u.id) || 0;
      const streakXp = currentStreak * XP_RULES.STREAK_DAY_XP;

      const xp =
        tasksXp + subtasksXp + onTimeXp + collabXp + commentsXp + streakXp;
      const levelInfo = getLevelInfo(xp);
      const totalDone = tasksCompleted + subtasksCompleted;
      const onTimeRate =
        withDueCount > 0
          ? Math.round((onTimeCount / withDueCount) * 100)
          : totalDone > 0
          ? 100
          : 0;

      return {
        rank: 0,
        userId: u.id,
        name: u.name,
        email: u.email,
        avatarUrl: u.avatarUrl,
        designation: u.designation,
        role: u.role,
        departmentId: u.departmentId,
        departmentName: u.department?.name ?? null,
        xp,
        level: levelInfo.level,
        levelTitle: levelInfo.title,
        levelProgress: levelInfo.progressPercent,
        tasksCompleted,
        subtasksCompleted,
        maydayCompleted,
        onTimeRate,
        collaborationsCompleted,
        commentsCount,
        currentStreak,
        breakdown: {
          tasksXp,
          subtasksXp,
          onTimeXp,
          collabXp,
          commentsXp,
          streakXp,
        },
      };
    });

    entries.sort((a, b) => {
      if (b.xp !== a.xp) return b.xp - a.xp;
      if (b.tasksCompleted !== a.tasksCompleted)
        return b.tasksCompleted - a.tasksCompleted;
      if (b.currentStreak !== a.currentStreak)
        return b.currentStreak - a.currentStreak;
      return a.name.localeCompare(b.name);
    });

    return entries.map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }));
  };

  return {
    periods: {
      all: buildPeriod(null),
      month: buildPeriod(monthStart),
      week: buildPeriod(weekStart),
    },
    departments,
  };
}
