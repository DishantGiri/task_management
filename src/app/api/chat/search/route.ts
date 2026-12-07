import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { CHAT_MESSAGE_INCLUDE, serializeMessage } from "@/lib/chat/server";

export const dynamic = "force-dynamic";

/** Search message text across every conversation I'm in. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ data: [] });

  const rows = await prisma.chatMessage.findMany({
    where: {
      type: { in: ["TEXT", "MEETING"] },
      deletedAt: null,
      conversation: { members: { some: { userId: user.id } } },
      OR: [
        { content: { contains: q } },
        { attachments: { some: { fileName: { contains: q } } } },
      ],
    },
    include: CHAT_MESSAGE_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return NextResponse.json({ data: rows.map(serializeMessage) });
}
