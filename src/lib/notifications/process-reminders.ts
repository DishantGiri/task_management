import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/permissions";
import { sendCustomReminderEmail } from "@/lib/email";

const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.AUTH_URL ||
  "https://lakshya.dailyworkreport.com"
).replace(/\/+$/, "");

const userCheckThrottle = new Map<string, number>();

/**
 * Fires due custom reminders for both Project Tickets (`Task.reminderAt`)
 * and Personal To-Dos (`PersonalTask.reminderAt`), delivering BOTH:
 * 1. Web App Notification (instant SSE + Desktop Popout + Web Push + Inbox)
 * 2. Email Reminder (`sendCustomReminderEmail`)
 */
export async function processDueCustomReminders(options?: {
  userId?: string;
  respectThrottle?: boolean;
}) {
  const userId = options?.userId;
  if (options?.respectThrottle && userId) {
    const nowMs = Date.now();
    const last = userCheckThrottle.get(userId) || 0;
    if (nowMs - last < 25_000) {
      return { ticketReminders: 0, personalReminders: 0 };
    }
    userCheckThrottle.set(userId, nowMs);
  }

  const now = new Date();

  const [dueTickets, duePersonal] = await Promise.all([
    prisma.task.findMany({
      where: {
        status: { not: "DONE" },
        reminderAt: { lte: now },
        reminderSentAt: null,
        ...(userId
          ? {
              OR: [
                { assigneeId: userId },
                { creatorId: userId },
                { collaborators: { some: { userId } } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        taskKey: true,
        title: true,
        parentId: true,
        reminderAt: true,
        project: { select: { name: true } },
        assignee: { select: { id: true, name: true, email: true, status: true } },
        creator: { select: { id: true, name: true, email: true, status: true } },
      },
      take: 50,
    }),
    prisma.personalTask.findMany({
      where: {
        status: { not: "DONE" },
        reminderAt: { lte: now },
        reminderSentAt: null,
        ...(userId ? { userId } : {}),
      },
      select: {
        id: true,
        title: true,
        category: true,
        reminderAt: true,
        user: { select: { id: true, name: true, email: true, status: true } },
      },
      take: 50,
    }),
  ]);

  let ticketReminders = 0;
  let personalReminders = 0;

  for (const task of dueTickets) {
    const recipient =
      task.assignee && task.assignee.status === "ACTIVE"
        ? task.assignee
        : task.creator.status === "ACTIVE"
        ? task.creator
        : null;

    // Claim reminder atomically so concurrent requests cannot double-send
    const claimed = await prisma.task.updateMany({
      where: { id: task.id, reminderSentAt: null },
      data: { reminderSentAt: now },
    });
    if (claimed.count === 0 || !recipient) continue;

    const timeLabel = task.reminderAt
      ? format(task.reminderAt, "EEE, MMM d · h:mm a")
      : format(now, "EEE, MMM d · h:mm a");
    const link = `/tasks?taskId=${task.parentId || task.id}`;

    await Promise.all([
      createNotification({
        userId: recipient.id,
        type: "DEADLINE_APPROACHING",
        title: `Reminder: ${task.taskKey}`,
        message: `"${task.title}" (${task.project.name}) — scheduled reminder`,
        link,
        taskId: task.id,
      }),
      sendCustomReminderEmail({
        to: recipient.email,
        recipientName: recipient.name,
        itemTitle: task.title,
        itemKey: task.taskKey,
        contextLabel: task.project.name,
        reminderTimeLabel: timeLabel,
        itemUrl: `${APP_BASE_URL}${link}`,
      }),
    ]);

    ticketReminders++;
  }

  for (const pt of duePersonal) {
    if (pt.user.status !== "ACTIVE") continue;

    const claimed = await prisma.personalTask.updateMany({
      where: { id: pt.id, reminderSentAt: null },
      data: { reminderSentAt: now },
    });
    if (claimed.count === 0) continue;

    const timeLabel = pt.reminderAt
      ? format(pt.reminderAt, "EEE, MMM d · h:mm a")
      : format(now, "EEE, MMM d · h:mm a");
    const link = "/personal-tasks";

    await Promise.all([
      createNotification({
        userId: pt.user.id,
        type: "DEADLINE_APPROACHING",
        title: `Personal Reminder: ${pt.title}`,
        message: `Your personal to-do in "${pt.category}" is scheduled now.`,
        link,
      }),
      sendCustomReminderEmail({
        to: pt.user.email,
        recipientName: pt.user.name,
        itemTitle: pt.title,
        contextLabel: `My To-Dos · ${pt.category}`,
        reminderTimeLabel: timeLabel,
        itemUrl: `${APP_BASE_URL}${link}`,
      }),
    ]);

    personalReminders++;
  }

  return { ticketReminders, personalReminders };
}
