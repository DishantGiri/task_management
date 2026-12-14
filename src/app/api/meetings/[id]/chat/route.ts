import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { decryptChatContent, encryptChatContent } from "@/lib/chat/crypto";
import { emitMeetingEvent } from "@/lib/meetings/realtime";
import {
  canActorAccessArtifacts,
  checkMeetingRateLimit,
  isMeetingHostOrCoHost,
  resolveMeetingActor,
} from "@/lib/meetings/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const breakoutRoomId = request.nextUrl.searchParams.get("breakoutRoomId") || null;
  const guestHeader = request.headers.get("x-meeting-guest-token");

  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const actor = await resolveMeetingActor(meeting.id, guestHeader);
  const isHost = isMeetingHostOrCoHost(meeting, actor);
  const isAdmitted = isHost || actor.participant?.status === "ADMITTED";
  const canReadPost = await canActorAccessArtifacts(meeting, actor);

  if (!isAdmitted && !canReadPost) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isAdmitted && actor.kind === "guest" && !meeting.allowGuestHistory) {
    return NextResponse.json({ error: "Guest chat history is disabled." }, { status: 403 });
  }

  const rows = await prisma.meetingChatMessage.findMany({
    where: {
      meetingId: meeting.id,
      breakoutRoomId,
      ...(actor.kind === "guest" ? { visibleToGuests: true } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 250,
  });

  return NextResponse.json({
    data: rows.map((m) => ({
      id: m.id,
      meetingId: m.meetingId,
      breakoutRoomId: m.breakoutRoomId,
      participantId: m.participantId,
      senderUserId: m.senderUserId,
      senderName: m.senderName,
      isGuest: m.isGuest,
      content: decryptChatContent(m.content),
      visibleToGuests: m.visibleToGuests,
      createdAt: m.createdAt.toISOString(),
    })),
  });
}

const sendChatSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  breakoutRoomId: z.string().nullable().optional(),
  visibleToGuests: z.boolean().default(true),
});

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

  const canSendChat =
    isHost ||
    (meeting.allowChat &&
      p.canChat &&
      p.role !== "VIEW_ONLY" &&
      (actor.kind !== "guest" || meeting.allowGuestChat));
  if (!canSendChat) {
    return NextResponse.json(
      { error: "Chat is disabled for your role in this meeting." },
      { status: 403 }
    );
  }

  const rl = checkMeetingRateLimit(`chat:${meeting.id}:${p.id}`, 20, 30_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "You are sending messages too quickly." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = sendChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid chat message" }, { status: 400 });
  }

  // Enforce breakout scoping: non-hosts can only post in their assigned breakout room
  const targetBreakoutId = isHost
    ? parsed.data.breakoutRoomId ?? p.breakoutRoomId ?? null
    : p.breakoutRoomId ?? null;

  const row = await prisma.meetingChatMessage.create({
    data: {
      meetingId: meeting.id,
      breakoutRoomId: targetBreakoutId,
      participantId: p.id,
      senderUserId: p.userId,
      senderName: p.displayName,
      isGuest: actor.kind === "guest",
      content: encryptChatContent(parsed.data.content),
      visibleToGuests: actor.kind === "guest" ? true : parsed.data.visibleToGuests,
    },
  });

  const dto = {
    id: row.id,
    meetingId: row.meetingId,
    breakoutRoomId: row.breakoutRoomId,
    participantId: row.participantId,
    senderUserId: row.senderUserId,
    senderName: row.senderName,
    isGuest: row.isGuest,
    content: parsed.data.content,
    visibleToGuests: row.visibleToGuests,
    createdAt: row.createdAt.toISOString(),
  };

  emitMeetingEvent(meeting.id, {
    kind: "chat-message",
    meetingId: meeting.id,
    message: dto,
  });

  return NextResponse.json({ data: dto }, { status: 201 });
}
