import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { deleteProjectPostAction } from "@/actions/project-posts";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ postId: string }> };

/** Delete a project post. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { postId } = await params;
  return runAction(() => deleteProjectPostAction(postId));
}
