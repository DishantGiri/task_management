import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAccessibleProjectIds,
  getCurrentUser,
  syncUpcomingDeadlineNotifications,
} from "@/lib/permissions";
import {
  subscribeTaskRealtimeEvents,
  subscribeUserNotifications,
  subscribeUserNotificationSync,
} from "@/lib/notifications/emitter";
import { ensureReminderSchedulerStarted } from "@/lib/notifications/reminder-scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  ensureReminderSchedulerStarted();
  void syncUpcomingDeadlineNotifications(user.id).catch(() => {});

  const [unreadCount, accessibleProjectIds] = await Promise.all([
    prisma.notification.count({
      where: { userId: user.id, isRead: false },
    }),
    getAccessibleProjectIds(user),
  ]);
  const accessibleProjectSet = accessibleProjectIds
    ? new Set(accessibleProjectIds)
    : null;

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // stream already closed
        }
      };

      // Initial connection confirmation with current unread snapshot
      send(
        `event: connected\ndata: ${JSON.stringify({ ok: true, unreadCount })}\n\n`
      );

      // Subscribe to real-time notifications & read-sync events for this user
      const unsubscribeNotifs = subscribeUserNotifications(user.id, (notif) => {
        send(`event: notification\ndata: ${JSON.stringify(notif)}\n\n`);
      });

      const unsubscribeSync = subscribeUserNotificationSync(user.id, (sync) => {
        send(`event: sync\ndata: ${JSON.stringify(sync)}\n\n`);
      });

      const unsubscribeTasks = subscribeTaskRealtimeEvents((taskEvent) => {
        if (
          accessibleProjectSet &&
          !accessibleProjectSet.has(taskEvent.projectId)
        ) {
          return;
        }
        send(`event: task\ndata: ${JSON.stringify(taskEvent)}\n\n`);
      });

      // Keep-alive heartbeat every 25s so Nginx / proxies keep the SSE stream open
      const heartbeat = setInterval(() => {
        send(`: ping ${Date.now()}\n\n`);
      }, 25000);

      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        unsubscribeNotifs();
        unsubscribeSync();
        unsubscribeTasks();
        try {
          controller.close();
        } catch {
          // ignore
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
