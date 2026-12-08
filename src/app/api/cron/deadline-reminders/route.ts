import { NextRequest, NextResponse } from "next/server";
import { addHours, format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { createNotification, getCurrentUser } from "@/lib/permissions";
import { sendDeadlineReminderEmail } from "@/lib/email";
import { processDueCustomReminders } from "@/lib/notifications/process-reminders";
import { processDueMeetingReminders } from "@/lib/chat/meetings";
import { runAutoDailyBackupIfDue } from "@/lib/backup";

const APP_BASE_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.AUTH_URL ||
  "https://lakshya.dailyworkreport.com";

async function isAuthorizedCronOrAdmin(request: NextRequest): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  const user = await getCurrentUser();
  return user?.role === "ADMIN";
}

async function runDeadlineReminders(request: NextRequest) {
  const authorized = await isAuthorizedCronOrAdmin(request);
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const in24Hours = addHours(now, 24);
  const dedupeCutoff = addHours(now, -20);

  // Find all open tasks due within the next 24 hours (1 day before due date)
  // that have an active assignee and have not already had a reminder email sent
  const dueSoonTasks = await prisma.task.findMany({
    where: {
      status: { not: "DONE" },
      dueDate: {
        gte: now,
        lte: in24Hours,
      },
      assigneeId: { not: null },
      assignee: { status: "ACTIVE" },
      OR: [
        { deadlineReminderSentAt: null },
        { deadlineReminderSentAt: { lt: dedupeCutoff } },
      ],
    },
    select: {
      id: true,
      taskKey: true,
      title: true,
      dueDate: true,
      parentId: true,
      project: { select: { name: true } },
      assignee: { select: { id: true, name: true, email: true } },
    },
    take: 100,
  });

  const results: Array<{
    taskKey: string;
    to: string;
    sent: boolean;
    provider: string;
    error?: string;
  }> = [];

  for (const task of dueSoonTasks) {
    if (!task.assignee?.email || !task.dueDate) continue;

    const dueDateLabel = format(task.dueDate, "EEE, MMM d, yyyy");
    const taskUrl = `${APP_BASE_URL.replace(/\/+$/, "")}/tasks?taskId=${
      task.parentId || task.id
    }`;

    const emailRes = await sendDeadlineReminderEmail({
      to: task.assignee.email,
      assigneeName: task.assignee.name,
      taskKey: task.taskKey,
      taskTitle: task.title,
      projectName: task.project.name,
      dueDateLabel,
      taskUrl,
    });

    if (emailRes.sent) {
      await prisma.task.update({
        where: { id: task.id },
        data: { deadlineReminderSentAt: new Date() },
      });

      await createNotification({
        userId: task.assignee.id,
        type: "DEADLINE_APPROACHING",
        title: `Due tomorrow: ${task.taskKey}`,
        message: `"${task.title}" is due on ${dueDateLabel}. Reminder email sent.`,
        link: `/tasks?taskId=${task.parentId || task.id}`,
        taskId: task.id,
      });
    }

    results.push({
      taskKey: task.taskKey,
      to: task.assignee.email,
      sent: emailRes.sent,
      provider: emailRes.provider,
      ...(emailRes.error ? { error: emailRes.error } : {}),
    });
  }

  const customReminders = await processDueCustomReminders();
  const meetingReminders = await processDueMeetingReminders();
  const dailyBackup = await runAutoDailyBackupIfDue().catch(() => ({
    created: false,
    backup: null,
  }));

  return NextResponse.json({
    ok: true,
    checked: dueSoonTasks.length,
    meetingReminders,
    dailyBackup,
    sent: results.filter((r) => r.sent).length,
    failed: results.filter((r) => !r.sent).length,
    customReminders,
    results,
  });
}

export async function POST(request: NextRequest) {
  return runDeadlineReminders(request);
}

export async function GET(request: NextRequest) {
  return runDeadlineReminders(request);
}
