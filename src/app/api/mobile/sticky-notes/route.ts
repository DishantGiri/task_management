import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { createStickyNoteAction } from "@/actions/sticky-notes";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** My sticky notes; create one. */
export async function GET(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  void request;
  const rows = await prisma.stickyNote.findMany({
    where: { userId: auth.id },
    orderBy: [{ isPinned: "desc" }, { position: "asc" }, { updatedAt: "desc" }],
  });
  return NextResponse.json({
    data: rows.map((n) => ({
      id: n.id,
      title: n.title,
      content: n.content,
      color: n.color,
      isPinned: n.isPinned,
      position: n.position,
      posX: n.posX,
      posY: n.posY,
      zIndex: n.zIndex,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => createStickyNoteAction(body), 201);
}
