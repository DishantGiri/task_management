import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { deletePersonalNoteAction, updatePersonalNoteAction } from "@/actions/personal-notes";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Update (title, content, isPinned; expectedUpdatedAt for conflict detection) or delete. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => updatePersonalNoteAction({ ...body, id }));
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  return runAction(() => deletePersonalNoteAction(id));
}
