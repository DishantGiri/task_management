import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { getAccessibleMessage } from "@/lib/chat/access";
import { broadcastMessageUpdate } from "@/lib/chat/server";

export const dynamic = "force-dynamic";

const schema = z.object({ emoji: z.string().trim().min(1).max(32) });

/** Toggle my reaction on a message. */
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
    return NextResponse.json({ error: "Invalid emoji" }, { status: 400 });
  }
  const { emoji } = parsed.data;

  const existing = await prisma.chatReaction.findUnique({
    where: { messageId_userId_emoji: { messageId: id, userId: user.id, emoji } },
    select: { id: true },
  });
  if (existing) {
    await prisma.chatReaction.delete({ where: { id: existing.id } });
  } else {
    const distinct = await prisma.chatReaction.groupBy({
      by: ["emoji"],
      where: { messageId: id },
    });
    if (distinct.length >= 20 && !distinct.some((d) => d.emoji === emoji)) {
      return NextResponse.json({ error: "Too many different reactions" }, { status: 400 });
    }
    await prisma.chatReaction
      .create({ data: { messageId: id, userId: user.id, emoji } })
      .catch(() => null); // double-click race → unique constraint
  }

  const message = await broadcastMessageUpdate(id);
  return NextResponse.json({ data: message });
}
