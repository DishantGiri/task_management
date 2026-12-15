import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { toggleCommentReactionAction } from "@/actions/tasks";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ commentId: string }> };

/** Toggle an emoji reaction on a task comment. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { commentId } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  if (typeof body.emoji !== "string") return apiError("VALIDATION", "emoji is required", 400);
  return runAction(() => toggleCommentReactionAction(commentId, body.emoji as string));
}
