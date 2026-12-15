import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { deleteMilestoneAction, updateMilestoneAction } from "@/actions/milestones";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Update or delete a milestone. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => updateMilestoneAction({ ...body, id }));
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  return runAction(() => deleteMilestoneAction(id));
}
