import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { createPersonalNoteAction } from "@/actions/personal-notes";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Notes I own or that are shared with me; create a note. Content is the Tiptap HTML string the website stores. */
export async function GET(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const rows = await prisma.personalNote.findMany({
    where: { OR: [{ userId: auth.id }, { shares: { some: { userId: auth.id } } }] },
    orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
    include: {
      user: { select: { id: true, name: true, avatarUrl: true } },
      shares: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true, designation: true } },
        },
      },
    },
  });
  const data = rows.map((n) => {
    const isOwner = n.userId === auth.id;
    const mine = n.shares.find((s) => s.userId === auth.id);
    return {
      id: n.id,
      title: n.title,
      icon: n.icon,
      content: n.content,
      isPinned: n.isPinned,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
      owner: n.user,
      isOwner,
      canEdit: isOwner || Boolean(mine?.canEdit),
      // Only the owner sees the full share list.
      shares: isOwner
        ? n.shares.map((s) => ({ userId: s.userId, canEdit: s.canEdit, user: s.user }))
        : [],
    };
  });
  void request;
  return NextResponse.json({ data });
}

export async function POST(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => createPersonalNoteAction(body), 201);
}
