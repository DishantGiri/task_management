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
  const members = await prisma.chatMember.findMany({
    where: { conversationId: id },
    select: { userId: true },
  });
  if (!members.some((m) => m.userId === user.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  emitToMembers(
    members.map((m) => m.userId).filter((uid) => uid !== user.id),
    {
      kind: "typing",
      conversationId: id,
      user: { id: user.id, name: user.name },
    }
  );
  return NextResponse.json({ ok: true });
}
