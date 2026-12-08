import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { broadcastMessageUpdate, postSystemMessage } from "@/lib/chat/server";

export const dynamic = "force-dynamic";

const schema = z.object({
  response: z.enum(["GOING", "MAYBE", "DECLINED"]).optional(),
  cancel: z.boolean().optional(),
});

/** RSVP to a meeting, or cancel it (organizer or group admin). */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const meeting = await prisma.chatMeeting.findFirst({
    where: { id, conversation: { members: { some: { userId: user.id } } } },
    select: {
      id: true,
      title: true,
      startsAt: true,
      createdById: true,
      messageId: true,
      conversationId: true,
      cancelledAt: true,
      conversation: {
        select: { members: { where: { userId: user.id }, select: { role: true } } },
      },
    },
  });
  if (!meeting) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (parsed.data.cancel) {
    const isAdmin = meeting.conversation.members[0]?.role === "ADMIN";
    if (meeting.createdById !== user.id && !isAdmin) {
      return NextResponse.json(
        { error: "Only the organizer can cancel this meeting" },
        { status: 403 }
      );
    }
    if (new Date() >= meeting.startsAt) {
      return NextResponse.json(
        { error: "This meeting has already started and cannot be cancelled" },
        { status: 400 }
      );
    }
    if (!meeting.cancelledAt) {
      await prisma.chatMeeting.update({ where: { id }, data: { cancelledAt: new Date() } });
      await postSystemMessage(
        meeting.conversationId,
        user.id,
        `${user.name} cancelled "${meeting.title}"`
      );
    }
  } else if (parsed.data.response) {
    if (meeting.cancelledAt) {
      return NextResponse.json({ error: "This meeting was cancelled" }, { status: 400 });
    }
    await prisma.chatMeetingRsvp.upsert({
      where: { meetingId_userId: { meetingId: id, userId: user.id } },
      create: { meetingId: id, userId: user.id, response: parsed.data.response },
      update: { response: parsed.data.response },
    });
  }

  const message = meeting.messageId
    ? await broadcastMessageUpdate(meeting.messageId)
    : null;
  return NextResponse.json({ data: message });
}
