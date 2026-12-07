import { subDays } from "date-fns";
import { prisma } from "@/lib/prisma";

export interface WorkStreakDay {
  date: string; // YYYY-MM-DD
  label: string; // Mon, Tue, ...
  active: boolean;
  isToday: boolean;
}

export interface UserWorkStreak {
  currentStreak: number;
  longestStreak: number;
  completedToday: boolean;
  completedTodayCount: number;
  totalActiveDays: number;
  last7Days: WorkStreakDay[];
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function getUserWorkStreak(
  userId: string
): Promise<UserWorkStreak> {
  const now = new Date();
  const lookbackStart = subDays(now, 365);

  const [completedTasks, completedPersonalTasks, completedLogs] =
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
        select: { completedAt: true },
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
        select: { createdAt: true },
      }),
    ]);

  const dayCounts = new Map<string, number>();

  for (const t of completedTasks) {
    if (!t.completedAt) continue;
    const key = toLocalDateKey(t.completedAt);
    dayCounts.set(key, (dayCounts.get(key) || 0) + 1);
  }

  for (const pt of completedPersonalTasks) {
    if (!pt.completedAt) continue;
    const key = toLocalDateKey(pt.completedAt);
    dayCounts.set(key, (dayCounts.get(key) || 0) + 1);
  }

  for (const log of completedLogs) {
    const key = toLocalDateKey(log.createdAt);
    dayCounts.set(key, (dayCounts.get(key) || 0) + 1);
  }

  const todayKey = toLocalDateKey(now);
  const completedTodayCount = dayCounts.get(todayKey) || 0;
  const completedToday = completedTodayCount > 0;

  // Compute current streak: start from today if active today, otherwise from yesterday
  // so the user's active streak isn't zeroed out before their first completion of the day.
  let currentStreak = 0;
  let cursorOffset = completedToday ? 0 : 1;

  while (cursorOffset <= 365) {
    const key = toLocalDateKey(subDays(now, cursorOffset));
    if (dayCounts.has(key)) {
      currentStreak += 1;
      cursorOffset += 1;
    } else {
      break;
    }
  }

  // Compute longest streak over the past 365 days
  let longestStreak = 0;
  let running = 0;
  for (let offset = 365; offset >= 0; offset -= 1) {
    const key = toLocalDateKey(subDays(now, offset));
    if (dayCounts.has(key)) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
  }

  // Last 7 days strip (oldest -> today)
  const dayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short" });
  const last7Days: WorkStreakDay[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = subDays(now, offset);
    const key = toLocalDateKey(d);
    last7Days.push({
      date: key,
      label: dayFormatter.format(d).slice(0, 2),
      active: dayCounts.has(key),
      isToday: offset === 0,
    });
  }

  return {
    currentStreak,
    longestStreak,
    completedToday,
    completedTodayCount,
    totalActiveDays: dayCounts.size,
    last7Days,
  };
}
