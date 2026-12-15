import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/permissions";
import { emitMeetingEvent } from "@/lib/meetings/realtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RECORDINGS_DIR = path.join(process.cwd(), "uploads", "meetings");

function isCronAuthorized(request: NextRequest): boolean {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!secret) return true;
  const auth = request.headers.get("authorization") || "";
  return auth === `Bearer ${secret}`;
}

export async function POST(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  let remindersSent = 0;
  let recordingsPurged = 0;
  let breakoutsClosed = 0;

  // 1. Send upcoming meeting reminders idempotently
  const soonWindow = new Date(now.getTime() + 60 * 60_000);
  const dueMeetings = await prisma.meeting.findMany({
    where: {
      status: "SCHEDULED",
      cancelledAt: null,
      reminderSentAt: null,
      remindMinutes: { gt: 0 },
      startsAt: { gte: now, lte: soonWindow },
    },
    include: {
      invites: { where: { revokedAt: null, userId: { not: null } } },
    },
  });

  for (const m of dueMeetings) {
    const remindAt = m.startsAt.getTime() - m.remindMinutes * 60_000;
    if (now.getTime() < remindAt) continue;

    // Atomically mark reminderSentAt so concurrent cron runs never double-send
    const claimed = await prisma.meeting.updateMany({
      where: { id: m.id, reminderSentAt: null },
      data: { reminderSentAt: now },
    });
    if (claimed.count === 0) continue;

    const recipientIds = new Set<string>([m.hostId]);
    for (const inv of m.invites) {
      if (inv.userId) recipientIds.add(inv.userId);
    }

    for (const userId of recipientIds) {
      await createNotification({
        userId,
        actorId: m.hostId,
        type: "MEETING",
        title: `Starting soon: ${m.title}`,
        message: `Your Taskquay meeting starts in ~${m.remindMinutes} min.`,
        link: `/meet/${m.code}`,
        taskId: m.taskId ?? undefined,
      }).catch(() => { });
    }
    remindersSent += 1;
  }

  // 2. Enforce workspace retention policy on expired recordings
  const expiredRecordings = await prisma.meetingRecording.findMany({
    where: {
      deletedAt: null,
      expiresAt: { lte: now },
    },
  });
  for (const rec of expiredRecordings) {
    if (rec.storagePath) {
      await fs
        .unlink(path.join(RECORDINGS_DIR, path.basename(rec.storagePath)))
        .catch(() => { });
    }
    await prisma.meetingRecording.update({
      where: { id: rec.id },
      data: {
        status: "DELETED",
        deletedAt: now,
        storagePath: null,
        externalUrl: null,
      },
    });
    recordingsPurged += 1;
  }

  // 3. Auto-close expired breakout rooms
  const expiredBreakouts = await prisma.meetingBreakoutRoom.findMany({
    where: { isOpen: true, endsAt: { lte: now } },
    select: { id: true, meetingId: true },
  });
  for (const bo of expiredBreakouts) {
    await prisma.meetingBreakoutRoom.update({
      where: { id: bo.id },
      data: { isOpen: false },
    });
    await prisma.meetingParticipant.updateMany({
      where: { breakoutRoomId: bo.id },
      data: { breakoutRoomId: null },
    });
    emitMeetingEvent(bo.meetingId, {
      kind: "breakouts-updated",
      meetingId: bo.meetingId,
      rooms: [],
      announcement: "Breakout room timer ended — returning to main room.",
    });
    breakoutsClosed += 1;
  }

  return NextResponse.json({
    ok: true,
    remindersSent,
    recordingsPurged,
    breakoutsClosed,
  });
}

export async function GET(request: NextRequest) {
  return POST(request);
}
