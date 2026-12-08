import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { createNotification, getCurrentUser } from "@/lib/permissions";
import {
  CHAT_MEETING_INCLUDE,
  CHAT_MESSAGE_INCLUDE,
  emitToMembers,
  serializeMeeting,
  serializeMessage,
} from "@/lib/chat/server";
import { REMIND_OPTIONS } from "@/lib/chat/meetings";
import { encryptChatContent } from "@/lib/chat/crypto";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function membership(conversationId: string, userId: string) {
  return prisma.chatMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true },
  });
}

/** Upcoming (and in-progress) meetings for a conversation. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await membership(id, user.id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const rows = await prisma.chatMeeting.findMany({
    where: {
      conversationId: id,
      cancelledAt: null,
      startsAt: { gte: new Date(Date.now() - 3 * 60 * 60 * 1000) },
    },
    include: CHAT_MEETING_INCLUDE,
    orderBy: { startsAt: "asc" },
    take: 20,
  });
  const now = Date.now();
  return NextResponse.json({
    data: rows
      .filter((m) => m.startsAt.getTime() + m.durationMin * 60_000 > now)
      .map(serializeMeeting),
  });
}

const createSchema = z.object({
  title: z.string().trim().min(1, "Give the meeting a title").max(200),
  description: z.string().trim().max(2000).optional(),
  startsAt: z.string().datetime({ offset: true }),
  durationMin: z.number().int().min(5).max(12 * 60),
  link: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => !v || /^https?:\/\/\S+$/i.test(v), "Meeting link must start with http(s)://")
    .optional(),
  remindMinutes: z
    .number()
    .int()
    .refine((v) => (REMIND_OPTIONS as readonly number[]).includes(v), "Invalid reminder"),
});

/** Schedule a meeting in this conversation and post it as a message. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await membership(id, user.id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid meeting" },
      { status: 400 }
    );
  }
  const input = parsed.data;
  const startsAt = new Date(input.startsAt);
  if (startsAt.getTime() < Date.now() - 60_000) {
    return NextResponse.json({ error: "Pick a time in the future" }, { status: 400 });
  }

  const now = new Date();
  const message = await prisma.$transaction(async (tx) => {
    const msg = await tx.chatMessage.create({
      data: {
        conversationId: id,
        senderId: user.id,
        type: "MEETING",
        content: encryptChatContent(input.title),
        createdAt: now,
      },
    });
    await tx.chatMeeting.create({
      data: {
        conversationId: id,
        createdById: user.id,
        messageId: msg.id,
        title: input.title,
        description: input.description || null,
        startsAt,
        durationMin: input.durationMin,
        link: input.link || null,
        remindMinutes: input.remindMinutes,
        rsvps: { create: { userId: user.id, response: "GOING" } },
      },
    });
    await tx.chatConversation.update({ where: { id }, data: { lastMessageAt: now } });
    await tx.chatMember.update({
      where: { conversationId_userId: { conversationId: id, userId: user.id } },
      data: { lastReadAt: now },
    });
    return tx.chatMessage.findUniqueOrThrow({
      where: { id: msg.id },
      include: CHAT_MESSAGE_INCLUDE,
    });
  });

  const dto = serializeMessage(message);
  const members = await prisma.chatMember.findMany({
    where: { conversationId: id },
    select: { userId: true, isMuted: true },
  });
  emitToMembers(
    members.map((m) => m.userId),
    { kind: "message", message: dto }
  );

  // Invite-style notification for everyone else.
  const when = format(startsAt, "EEE, MMM d 'at' h:mm a");
  void Promise.all(
    members
      .filter((m) => m.userId !== user.id)
      .map((m) =>
        createNotification({
          userId: m.userId,
          actorId: user.id,
          type: "MEETING",
          title: `${user.name} scheduled "${input.title}"`,
          message: when,
          link: `/chat?c=${id}`,
        }).catch(() => null)
      )
  );

  return NextResponse.json({ data: dto }, { status: 201 });
}

