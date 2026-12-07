import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/permissions";
import { emitChatEvent } from "@/lib/notifications/emitter";
import { CHAT_MEETING_INCLUDE, serializeMeeting } from "@/lib/chat/server";
import type { ChatStreamEvent } from "@/lib/chat/types";

export const REMIND_OPTIONS = [0, 5, 10, 15, 30, 60, 1440] as const;

const globalForMeetings = globalThis as unknown as {
  __lakshyaMeetingCheckAt?: number;
};

function meetingTitleFor(conv: {
  type: string;
  name: string | null;
}): string {
  return conv.type === "GROUP" ? conv.name ?? "Group chat" : "Direct message";
}

/**
 * Sends meeting reminders that are due:
 *  - "soon": remindMinutes before the start (skipped when remindMinutes is 0)
 *  - "now":  at the start time
 * Runs from the notifications poll (every open app, ~60s) and the cron route.
 * Each phase is claimed with a conditional update, so it fires exactly once.
 */
export async function processDueMeetingReminders(options?: {
  respectThrottle?: boolean;
}) {
  if (options?.respectThrottle) {
    const last = globalForMeetings.__lakshyaMeetingCheckAt ?? 0;
    if (Date.now() - last < 15_000) return { soon: 0, now: 0 };
  }
  globalForMeetings.__lakshyaMeetingCheckAt = Date.now();

  const now = new Date();
  const horizon = new Date(now.getTime() + 24 * 60 * 60 * 1000 + 60_000);

  const candidates = await prisma.chatMeeting.findMany({
    where: {
      cancelledAt: null,
      startsAt: { lte: horizon, gte: new Date(now.getTime() - 60 * 60 * 1000) },
      OR: [{ reminderSentAt: null }, { startNotifiedAt: null }],
    },
    include: {
      ...CHAT_MEETING_INCLUDE,
      conversation: {
        select: {
          type: true,
          name: true,
          members: { select: { userId: true } },
        },
      },
    },
    take: 200,
  });

  let soon = 0;
  let started = 0;

  for (const m of candidates) {
    const startMs = m.startsAt.getTime();
    const endMs = startMs + m.durationMin * 60_000;
    let phase: "soon" | "now" | null = null;

    if (
      !m.startNotifiedAt &&
      now.getTime() >= startMs &&
      now.getTime() < endMs
    ) {
      const claimed = await prisma.chatMeeting.updateMany({
        where: { id: m.id, startNotifiedAt: null },
        data: { startNotifiedAt: now, reminderSentAt: m.reminderSentAt ?? now },
      });
      if (claimed.count) phase = "now";
    } else if (
      !m.reminderSentAt &&
      m.remindMinutes > 0 &&
      now.getTime() >= startMs - m.remindMinutes * 60_000 &&
      now.getTime() < startMs
    ) {
      const claimed = await prisma.chatMeeting.updateMany({
        where: { id: m.id, reminderSentAt: null },
        data: { reminderSentAt: now },
      });
      if (claimed.count) phase = "soon";
    }
    if (!phase) continue;
    if (phase === "soon") soon++;
    else started++;

    const declined = new Set(
      m.rsvps.filter((r) => r.response === "DECLINED").map((r) => r.userId)
    );
    const recipients = m.conversation.members
      .map((x) => x.userId)
      .filter((uid) => !declined.has(uid));

    const mins = Math.max(1, Math.round((startMs - now.getTime()) / 60_000));
    const when =
      phase === "now"
        ? "is starting now"
        : mins >= 60 * 20
        ? `is tomorrow at ${format(m.startsAt, "h:mm a")}`
        : mins >= 60
        ? `starts in ${Math.round(mins / 60)} h`
        : `starts in ${mins} min`;
    const conversationTitle = meetingTitleFor(m.conversation);

    await Promise.all(
      recipients.map((uid) =>
        createNotification({
          userId: uid,
          type: "MEETING",
          title: `📅 ${m.title} ${when}`,
          message: m.link ? `Join: ${m.link}` : `In ${conversationTitle}`,
          link: `/chat?c=${m.conversationId}`,
        }).catch(() => null)
      )
    );

    emitChatEvent(recipients, {
      kind: "meeting-reminder",
      phase,
      meeting: serializeMeeting(m),
      conversationTitle,
    } satisfies ChatStreamEvent);
  }

  return { soon, now: started };
}
