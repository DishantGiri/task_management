import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { deleteTaskLinkAction } from "@/actions/tasks";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ linkId: string }> };

/** Remove a task link. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { linkId } = await params;
  return runAction(() => deleteTaskLinkAction(linkId));
}
