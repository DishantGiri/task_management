import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { CHAT_MESSAGE_INCLUDE, serializeMessage } from "@/lib/chat/server";

export const dynamic = "force-dynamic";

/** Pinned messages of a conversation, newest pin first. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const member = await prisma.chatMember.findUnique({
    where: { conversationId_userId: { conversationId: id, userId: user.id } },
    select: { id: true },
  });
  if (!member) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const rows = await prisma.chatMessage.findMany({
    where: { conversationId: id, pinnedAt: { not: null }, deletedAt: null },
    include: CHAT_MESSAGE_INCLUDE,
    orderBy: { pinnedAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ data: rows.map(serializeMessage) });
}
