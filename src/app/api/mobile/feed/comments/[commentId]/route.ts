import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { deleteSocialComment } from "@/actions/social";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ commentId: string }> };

/** Delete a comment (author or admin). */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { commentId } = await params;
  return runAction(() => deleteSocialComment(commentId));
}
