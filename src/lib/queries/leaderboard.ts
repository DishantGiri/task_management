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
  OVERDUE_PENALTY_BY_PRIORITY: {
    MAYDAY: 40,
    URGENT: 30,
    HIGH: 25,
    MEDIUM: 20,
    LOW: 10,
  } as Record<Priority, number>,
  SUBTASK_OVERDUE_PENALTY: 10,
  /** Partial accountability ratio for collaborators/assignees who finished their own part while the parent ticket is still overdue */
  SHARED_OVERDUE_RATIO: 0.25,
  SHARED_OVERDUE_MIN_PENALTY: 5,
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
  overduePenaltyCount: number;
  sharedOverdueCount: number;
  breakdown: {
    tasksXp: number;
    subtasksXp: number;
    onTimeXp: number;
    collabXp: number;
    commentsXp: number;
    streakXp: number;
    overduePenaltyXp: number;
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

/**
 * Date-only due dates from <DatePicker> are stored at 00:00:00.000Z.
 * Extracting the calendar date ensures a task due on YYYY-MM-DD stays on time
 * for the entire day (until end of that calendar day), matching `isTaskOverdue`.
 */
function toDueDateKey(date: Date): string {
  if (
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  ) {
    return date.toISOString().slice(0, 10);
  }
  return toLocalDateKey(date);
}

function computeStreakFromDaySet(
  daySet: Set<string>,
  now: Date,
  manualHolidays: Set<string>
): number {
  const todayKey = toLocalDateKey(now);
  let streak = 0;
  let offset = daySet.has(todayKey) ? 0 : 1;
  while (offset <= 365) {
    const d = subDays(now, offset);
    const key = toLocalDateKey(d);
    if (daySet.has(key)) {
      streak += 1;
      offset += 1;
    } else if (d.getDay() === 6 || manualHolidays.has(key)) {
      offset += 1;
    } else {
      break;
    }
  }
  return streak;
}

function getPartialOverduePenalty(fullPenalty: number): number {
  return Math.max(
    XP_RULES.SHARED_OVERDUE_MIN_PENALTY,
    Math.round(fullPenalty * XP_RULES.SHARED_OVERDUE_RATIO)
  );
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
    dueTasks,
    officeHolidays,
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
            "LINK_ADDED",
          ],
        },
      },
      select: {
        actorId: true,
        createdAt: true,
      },
    }),
    prisma.task.findMany({
      where: {
        dueDate: { not: null },
      },
      select: {
        id: true,
        parentId: true,
        status: true,
        priority: true,
        dueDate: true,
        completedAt: true,
        updatedAt: true,
        assigneeId: true,
        collaborators: { select: { userId: true } },
        subtasks: {
          select: {
            id: true,
            status: true,
            dueDate: true,
            completedAt: true,
            updatedAt: true,
            assigneeId: true,
          },
        },
      },
    }),
    prisma.officeHoliday.findMany({
      where: {
        date: {
          gte: toLocalDateKey(streakLookback),
          lte: toLocalDateKey(now),
        },
      },
      select: { date: true },
    }),
  ]);

  const manualHolidaySet = new Set(officeHolidays.map((h) => h.date));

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
    streakByUser.set(
      u.id,
      days ? computeStreakFromDaySet(days, now, manualHolidaySet) : 0
    );
  }

  const computeOverduePenalties = (since: Date | null) => {
    const penaltyByUser = new Map<
      string,
      { xp: number; fullCount: number; sharedCount: number }
    >();
    const penalizedParentIds = new Set<string>();

    const addPenalty = (
      userId: string,
      amount: number,
      kind: "full" | "shared"
    ) => {
      const curr = penaltyByUser.get(userId) || {
        xp: 0,
        fullCount: 0,
        sharedCount: 0,
      };
      curr.xp += amount;
      if (kind === "full") curr.fullCount += 1;
      else curr.sharedCount += 1;
      penaltyByUser.set(userId, curr);
    };

    const todayKey = toLocalDateKey(now);

    const isTaskOverdueInPeriod = (t: {
      status: string;
      dueDate: Date | null;
      completedAt: Date | null;
      updatedAt: Date;
    }): boolean => {
      if (!t.dueDate) return false;
      const dueKey = toDueDateKey(t.dueDate);
      if (t.status === "DONE") {
        const doneAt = t.completedAt || t.updatedAt;
        if (toLocalDateKey(doneAt) <= dueKey) return false;
        if (since && doneAt < since) return false;
        return true;
      }
      if (dueKey >= todayKey) return false;
      if (since && t.dueDate < since) return false;
      return true;
    };

    // 1. Evaluate overdue parent tickets first (handles collaborator shared accountability)
    for (const t of dueTasks) {
      if (t.parentId !== null || !t.dueDate) continue;
      if (!isTaskOverdueInPeriod(t)) continue;

      penalizedParentIds.add(t.id);
      const fullPenalty =
        XP_RULES.OVERDUE_PENALTY_BY_PRIORITY[t.priority] ?? 20;
      const partialPenalty = getPartialOverduePenalty(fullPenalty);

      if (t.subtasks.length > 0) {
        const involvedUserIds = new Set<string>();
        if (t.assigneeId) involvedUserIds.add(t.assigneeId);
        for (const c of t.collaborators) involvedUserIds.add(c.userId);
        for (const s of t.subtasks) {
          if (s.assigneeId) involvedUserIds.add(s.assigneeId);
        }

        const hasIncompleteSubtasks = t.subtasks.some(
          (s) => s.status !== "DONE"
        );

        for (const uid of involvedUserIds) {
          const userSubs = t.subtasks.filter((s) => s.assigneeId === uid);
          if (userSubs.length > 0) {
            const finishedAllOwnPartsOnTime = userSubs.every((s) => {
              if (s.status !== "DONE") return false;
              const subDoneAt = s.completedAt || s.updatedAt;
              const subDeadline = s.dueDate || t.dueDate!;
              return toLocalDateKey(subDoneAt) <= toDueDateKey(subDeadline);
            });

            if (finishedAllOwnPartsOnTime) {
              // Completed their own part on time, but parent ticket is overdue due to another collaborator
              addPenalty(uid, partialPenalty, "shared");
            } else {
              // Directly left their subtask incomplete or finished it late
              addPenalty(uid, fullPenalty, "full");
            }
          } else if (uid === t.assigneeId) {
            // Parent assignee without a personal subtask: partial if blocked by others' incomplete subtasks, full if all subtasks were done
            addPenalty(
              uid,
              hasIncompleteSubtasks ? partialPenalty : fullPenalty,
              hasIncompleteSubtasks ? "shared" : "full"
            );
          } else {
            // Collaborator without a dedicated subtask shares partial accountability for overdue parent
            addPenalty(uid, partialPenalty, "shared");
          }
        }
      } else {
        // Standalone overdue ticket (no subtasks): primary assignee gets full penalty, collaborators get partial penalty
        if (t.assigneeId) {
          addPenalty(t.assigneeId, fullPenalty, "full");
        }
        for (const c of t.collaborators) {
          if (c.userId !== t.assigneeId) {
            addPenalty(c.userId, partialPenalty, "shared");
          }
        }
      }
    }

    // 2. Evaluate standalone overdue subtasks whose parent ticket was NOT already penalized
    for (const t of dueTasks) {
      if (t.parentId === null || !t.assigneeId) continue;
      if (penalizedParentIds.has(t.parentId)) continue;
      if (!isTaskOverdueInPeriod(t)) continue;
      addPenalty(t.assigneeId, XP_RULES.SUBTASK_OVERDUE_PENALTY, "full");
    }

    return penaltyByUser;
  };

  const buildPeriod = (since: Date | null): LeaderboardEntry[] => {
    const overdueMap = computeOverduePenalties(since);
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
          if (toLocalDateKey(doneAt) <= toDueDateKey(t.dueDate)) {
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
      const overdueInfo = overdueMap.get(u.id) || {
        xp: 0,
        fullCount: 0,
        sharedCount: 0,
      };
      const overduePenaltyXp = overdueInfo.xp;

      const xp = Math.max(
        0,
        tasksXp +
          subtasksXp +
          onTimeXp +
          collabXp +
          commentsXp +
          streakXp -
          overduePenaltyXp
      );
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
        overduePenaltyCount: overdueInfo.fullCount,
        sharedOverdueCount: overdueInfo.sharedCount,
        breakdown: {
          tasksXp,
          subtasksXp,
          onTimeXp,
          collabXp,
          commentsXp,
          streakXp,
          overduePenaltyXp,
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
