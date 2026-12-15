import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { updateNoteSharesAction } from "@/actions/personal-notes";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Replace the share list (owner only): shares: [{ userId, canEdit }]. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => updateNoteSharesAction({ noteId: id, shares: body.shares }));
}
