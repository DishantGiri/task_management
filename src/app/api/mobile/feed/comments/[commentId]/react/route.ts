import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { reactToSocialComment } from "@/actions/social";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ commentId: string }> };

/** Toggle my single reaction on a comment. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { commentId } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  if (typeof body.emoji !== "string") return apiError("VALIDATION", "emoji is required", 400);
  return runAction(() => reactToSocialComment(commentId, body.emoji as string));
}
