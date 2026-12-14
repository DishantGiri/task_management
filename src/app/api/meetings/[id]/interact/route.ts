import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  emitMeetingEvent,
  updateLivePeersByParticipant,
} from "@/lib/meetings/realtime";
import {
  checkMeetingRateLimit,
  isMeetingHostOrCoHost,
  recordMeetingAudit,
  resolveMeetingActor,
} from "@/lib/meetings/security";
import {
  MEETING_PARTICIPANT_INCLUDE,
  serializeBreakoutRoom,
  serializeMeetingParticipant,
  serializeMeetingPoll,
  serializeMeetingQaItem,
} from "@/lib/meetings/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const interactSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("poll-create"),
    question: z.string().trim().min(2).max(300),
    options: z.array(z.string().trim().min(1).max(120)).min(2).max(8),
    isAnonymous: z.boolean().default(false),
    showResults: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("poll-vote"),
    pollId: z.string().min(1),
    optionIndex: z.number().int().min(0).max(7),
  }),
  z.object({
    action: z.literal("poll-close"),
    pollId: z.string().min(1),
  }),
  z.object({
    action: z.literal("qa-ask"),
    question: z.string().trim().min(2).max(1000),
  }),
  z.object({
    action: z.literal("qa-upvote"),
    qaItemId: z.string().min(1),
  }),
  z.object({
    action: z.literal("qa-answer"),
    qaItemId: z.string().min(1),
    answer: z.string().trim().max(2000).optional(),
    isAnswered: z.boolean().optional(),
    isPinned: z.boolean().optional(),
    isHidden: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("breakout-create"),
    names: z.array(z.string().trim().min(1).max(80)).min(1).max(12),
    durationMin: z.number().int().min(1).max(180).nullable().optional(),
    autoAssign: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("breakout-assign"),
    participantId: z.string().min(1),
    breakoutRoomId: z.string().nullable(),
  }),
  z.object({
    action: z.literal("breakout-announce"),
    message: z.string().trim().min(1).max(500),
  }),
  z.object({
    action: z.literal("breakout-help"),
    breakoutRoomId: z.string().min(1),
  }),
  z.object({
    action: z.literal("breakout-close-all"),
  }),
]);

async function broadcastBreakouts(meetingId: string, announcement?: string | null) {
  const rooms = await prisma.meetingBreakoutRoom.findMany({
    where: { meetingId },
    include: { participants: { select: { id: true } } },
    orderBy: { createdAt: "asc" },
  });
  const serialized = rooms.map(serializeBreakoutRoom);
  emitMeetingEvent(meetingId, {
    kind: "breakouts-updated",
    meetingId,
    rooms: serialized,
    announcement,
  });
  return serialized;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const guestHeader = request.headers.get("x-meeting-guest-token");

  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const actor = await resolveMeetingActor(meeting.id, guestHeader);
  const isHost = isMeetingHostOrCoHost(meeting, actor);
  const p = actor.participant;

  if (!p || p.isBlocked || (!isHost && p.status !== "ADMITTED")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rl = checkMeetingRateLimit(`interact:${meeting.id}:${p.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = interactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid interaction payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const voterKey = p.id;

  /* ------------------------------ POLLS ------------------------------ */
  if (input.action === "poll-create") {
    if (!isHost) {
      return NextResponse.json(
        { error: "Only hosts can create polls." },
        { status: 403 }
      );
    }
    const poll = await prisma.meetingPoll.create({
      data: {
        meetingId: meeting.id,
        createdById: actor.user?.id ?? p.id,
        question: input.question,
        options: input.options,
        isAnonymous: input.isAnonymous,
        showResults: input.showResults,
      },
      include: { votes: true },
    });
    const dto = serializeMeetingPoll(poll, voterKey, true);
    emitMeetingEvent(meeting.id, { kind: "poll-updated", meetingId: meeting.id, poll: dto });
    return NextResponse.json({ data: dto }, { status: 201 });
  }

  if (input.action === "poll-vote") {
    if (!isHost && (!meeting.allowPolls || p.role === "VIEW_ONLY")) {
      return NextResponse.json({ error: "Polls are disabled." }, { status: 403 });
    }
    const poll = await prisma.meetingPoll.findFirst({
      where: { id: input.pollId, meetingId: meeting.id },
    });
    if (!poll || poll.isClosed) {
      return NextResponse.json({ error: "Poll is closed or missing." }, { status: 400 });
    }
    const opts = Array.isArray(poll.options) ? poll.options : [];
    if (input.optionIndex >= opts.length) {
      return NextResponse.json({ error: "Invalid option" }, { status: 400 });
    }

    await prisma.meetingPollVote.upsert({
      where: { pollId_voterKey: { pollId: poll.id, voterKey } },
      create: {
        pollId: poll.id,
        voterKey,
        voterName: p.displayName,
        optionIndex: input.optionIndex,
      },
      update: { optionIndex: input.optionIndex },
    });

    const refreshed = await prisma.meetingPoll.findUniqueOrThrow({
      where: { id: poll.id },
      include: { votes: true },
    });
    const dto = serializeMeetingPoll(refreshed, voterKey, isHost);
    emitMeetingEvent(meeting.id, { kind: "poll-updated", meetingId: meeting.id, poll: dto });
    return NextResponse.json({ data: dto });
  }

  if (input.action === "poll-close") {
    if (!isHost) {
      return NextResponse.json({ error: "Host permission required" }, { status: 403 });
    }
    const updated = await prisma.meetingPoll.update({
      where: { id: input.pollId },
      data: { isClosed: true, showResults: true },
      include: { votes: true },
    });
    const dto = serializeMeetingPoll(updated, voterKey, true);
    emitMeetingEvent(meeting.id, { kind: "poll-updated", meetingId: meeting.id, poll: dto });
    return NextResponse.json({ data: dto });
  }

  /* ------------------------------ Q & A ------------------------------ */
  if (input.action === "qa-ask") {
    if (!isHost && (!meeting.allowQa || p.role === "VIEW_ONLY")) {
      return NextResponse.json({ error: "Q&A is disabled." }, { status: 403 });
    }
    const item = await prisma.meetingQaItem.create({
      data: {
        meetingId: meeting.id,
        authorParticipantId: p.id,
        authorUserId: p.userId,
        authorName: p.displayName,
        question: input.question,
      },
      include: { upvotes: true },
    });
    const dto = serializeMeetingQaItem(item, voterKey);
    emitMeetingEvent(meeting.id, { kind: "qa-updated", meetingId: meeting.id, item: dto });
    return NextResponse.json({ data: dto }, { status: 201 });
  }

  if (input.action === "qa-upvote") {
    if (!isHost && !meeting.allowQa) {
      return NextResponse.json({ error: "Q&A is disabled." }, { status: 403 });
    }
    const existing = await prisma.meetingQaUpvote.findUnique({
      where: { qaItemId_voterKey: { qaItemId: input.qaItemId, voterKey } },
    });
    if (existing) {
      await prisma.meetingQaUpvote.delete({ where: { id: existing.id } });
    } else {
      await prisma.meetingQaUpvote.create({
        data: { qaItemId: input.qaItemId, voterKey },
      });
    }
    const count = await prisma.meetingQaUpvote.count({
      where: { qaItemId: input.qaItemId },
    });
    const updated = await prisma.meetingQaItem.update({
      where: { id: input.qaItemId },
      data: { upvoteCount: count },
      include: { upvotes: true },
    });
    const dto = serializeMeetingQaItem(updated, voterKey);
    emitMeetingEvent(meeting.id, { kind: "qa-updated", meetingId: meeting.id, item: dto });
    return NextResponse.json({ data: dto });
  }

  if (input.action === "qa-answer") {
    if (!isHost) {
      return NextResponse.json({ error: "Host permission required" }, { status: 403 });
    }
    const updated = await prisma.meetingQaItem.update({
      where: { id: input.qaItemId },
      data: {
        ...(input.answer !== undefined ? { answer: input.answer } : {}),
        ...(input.isAnswered !== undefined
          ? { isAnswered: input.isAnswered }
          : input.answer
          ? { isAnswered: true }
          : {}),
        ...(input.isPinned !== undefined ? { isPinned: input.isPinned } : {}),
        ...(input.isHidden !== undefined ? { isHidden: input.isHidden } : {}),
      },
      include: { upvotes: true },
    });
    const dto = serializeMeetingQaItem(updated, voterKey);
    emitMeetingEvent(meeting.id, { kind: "qa-updated", meetingId: meeting.id, item: dto });
    return NextResponse.json({ data: dto });
  }

  /* ------------------------- BREAKOUT ROOMS ------------------------- */
  if (input.action === "breakout-create") {
    if (!isHost) {
      return NextResponse.json({ error: "Host permission required" }, { status: 403 });
    }
    const endsAt = input.durationMin
      ? new Date(Date.now() + input.durationMin * 60_000)
      : null;

    const createdRooms = [];
    for (const name of input.names) {
      const room = await prisma.meetingBreakoutRoom.create({
        data: { meetingId: meeting.id, name, isOpen: true, endsAt },
      });
      createdRooms.push(room);
    }

    if (input.autoAssign && createdRooms.length > 0) {
      const admitted = await prisma.meetingParticipant.findMany({
        where: {
          meetingId: meeting.id,
          status: "ADMITTED",
          role: { notIn: ["HOST", "CO_HOST"] },
        },
      });
      for (let i = 0; i < admitted.length; i++) {
        const room = createdRooms[i % createdRooms.length];
        const updated = await prisma.meetingParticipant.update({
          where: { id: admitted[i].id },
          data: { breakoutRoomId: room.id },
          include: MEETING_PARTICIPANT_INCLUDE,
        });
        const peers = updateLivePeersByParticipant(meeting.id, updated.id, {
          breakoutRoomId: room.id,
        });
        for (const peer of peers) {
          emitMeetingEvent(meeting.id, { kind: "peer-updated", meetingId: meeting.id, peer });
        }
        emitMeetingEvent(meeting.id, {
          kind: "participant-updated",
          meetingId: meeting.id,
          participant: serializeMeetingParticipant(updated),
        });
      }
    }

    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user?.id,
      actorName: actor.user?.name ?? p.displayName,
      action: "breakout.created",
      metadata: { count: createdRooms.length, autoAssign: input.autoAssign },
    });

    const rooms = await broadcastBreakouts(meeting.id);
    return NextResponse.json({ data: rooms }, { status: 201 });
  }

  if (input.action === "breakout-assign") {
    // Hosts can assign anyone; participants can return themselves to main room (null)
    if (!isHost && (input.participantId !== p.id || input.breakoutRoomId !== null)) {
      return NextResponse.json({ error: "Host permission required" }, { status: 403 });
    }
    const updated = await prisma.meetingParticipant.update({
      where: { id: input.participantId },
      data: { breakoutRoomId: input.breakoutRoomId },
      include: MEETING_PARTICIPANT_INCLUDE,
    });
    const peers = updateLivePeersByParticipant(meeting.id, updated.id, {
      breakoutRoomId: input.breakoutRoomId,
    });
    for (const peer of peers) {
      emitMeetingEvent(meeting.id, { kind: "peer-updated", meetingId: meeting.id, peer });
    }
    emitMeetingEvent(meeting.id, {
      kind: "participant-updated",
      meetingId: meeting.id,
      participant: serializeMeetingParticipant(updated),
    });
    const rooms = await broadcastBreakouts(meeting.id);
    return NextResponse.json({ data: rooms });
  }

  if (input.action === "breakout-announce") {
    if (!isHost) {
      return NextResponse.json({ error: "Host permission required" }, { status: 403 });
    }
    await prisma.meetingBreakoutRoom.updateMany({
      where: { meetingId: meeting.id, isOpen: true },
      data: { announcement: input.message },
    });
    const rooms = await broadcastBreakouts(meeting.id, input.message);
    return NextResponse.json({ data: rooms });
  }

  if (input.action === "breakout-help") {
    await prisma.meetingBreakoutRoom.update({
      where: { id: input.breakoutRoomId },
      data: { helpRequestedAt: new Date() },
    });
    const rooms = await broadcastBreakouts(
      meeting.id,
      `${p.displayName} requested host assistance in a breakout room.`
    );
    return NextResponse.json({ data: rooms });
  }

  // breakout-close-all
  if (!isHost) {
    return NextResponse.json({ error: "Host permission required" }, { status: 403 });
  }
  await prisma.meetingBreakoutRoom.updateMany({
    where: { meetingId: meeting.id },
    data: { isOpen: false },
  });
  const inBreakouts = await prisma.meetingParticipant.findMany({
    where: { meetingId: meeting.id, breakoutRoomId: { not: null } },
  });
  for (const part of inBreakouts) {
    const updated = await prisma.meetingParticipant.update({
      where: { id: part.id },
      data: { breakoutRoomId: null },
      include: MEETING_PARTICIPANT_INCLUDE,
    });
    const peers = updateLivePeersByParticipant(meeting.id, updated.id, {
      breakoutRoomId: null,
    });
    for (const peer of peers) {
      emitMeetingEvent(meeting.id, { kind: "peer-updated", meetingId: meeting.id, peer });
    }
    emitMeetingEvent(meeting.id, {
      kind: "participant-updated",
      meetingId: meeting.id,
      participant: serializeMeetingParticipant(updated),
    });
  }
  const rooms = await broadcastBreakouts(
    meeting.id,
    "Breakout rooms closed. Everyone returned to the main room."
  );
  return NextResponse.json({ data: rooms });
}
