import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { emitToMembers } from "@/lib/chat/server";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const now = new Date();

  const updated = await prisma.chatMember.updateMany({
    where: { conversationId: id, userId: user.id },
    data: { lastReadAt: now },
  });
  if (updated.count === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const members = await prisma.chatMember.findMany({
    where: { conversationId: id },
    select: { userId: true },
  });
  emitToMembers(
    members.map((m) => m.userId),
    {
      kind: "read",
      conversationId: id,
      userId: user.id,
      lastReadAt: now.toISOString(),
    }
  );

  return NextResponse.json({ ok: true, lastReadAt: now.toISOString() });
}
