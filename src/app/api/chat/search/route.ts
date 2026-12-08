import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { CHAT_MESSAGE_INCLUDE, serializeMessage } from "@/lib/chat/server";

export const dynamic = "force-dynamic";

/**
 * Search decrypted message text & attachment names across conversations the
 * current user is a member of. Supports both AES-256-GCM encrypted rows and
 * legacy plaintext rows seamlessly.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ data: [] });
  const needle = q.toLowerCase();

  const rows = await prisma.chatMessage.findMany({
    where: {
      type: { in: ["TEXT", "MEETING"] },
      deletedAt: null,
      conversation: { members: { some: { userId: user.id } } },
    },
    include: CHAT_MESSAGE_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  const matches = [];
  for (const row of rows) {
    const serialized = serializeMessage(row);
    const textHit = serialized.content.toLowerCase().includes(needle);
    const fileHit = serialized.attachments.some((a) =>
      a.fileName.toLowerCase().includes(needle)
    );
    if (textHit || fileHit) {
      matches.push(serialized);
      if (matches.length >= 30) break;
    }
  }

  return NextResponse.json({ data: matches });
}
