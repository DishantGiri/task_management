import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { getAccessibleMessage } from "@/lib/chat/access";
import { broadcastMessageUpdate, postSystemMessage } from "@/lib/chat/server";

export const dynamic = "force-dynamic";

const MAX_PINS = 50;
const schema = z.object({ pinned: z.boolean() });

/** Pin or unpin a message for everyone in the conversation. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const msg = await getAccessibleMessage(id, user.id);
  if (!msg || msg.deletedAt || msg.type === "SYSTEM") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (parsed.data.pinned && !msg.pinnedAt) {
    const count = await prisma.chatMessage.count({
      where: { conversationId: msg.conversationId, pinnedAt: { not: null } },
    });
    if (count >= MAX_PINS) {
      return NextResponse.json(
        { error: `A conversation can have up to ${MAX_PINS} pinned messages` },
        { status: 400 }
      );
    }
    await prisma.chatMessage.update({
      where: { id },
      data: { pinnedAt: new Date(), pinnedById: user.id },
    });
    await postSystemMessage(msg.conversationId, user.id, `${user.name} pinned a message`);
  } else if (!parsed.data.pinned && msg.pinnedAt) {
    await prisma.chatMessage.update({
      where: { id },
      data: { pinnedAt: null, pinnedById: null },
    });
  }

  const message = await broadcastMessageUpdate(id);
  return NextResponse.json({ data: message });
}
