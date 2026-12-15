import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { removeProjectMemberAction } from "@/actions/projects";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; userId: string }> };

/** Remove a project member. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id, userId } = await params;
  return runAction(() => removeProjectMemberAction(id, userId));
}
