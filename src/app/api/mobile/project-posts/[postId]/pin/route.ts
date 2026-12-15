import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { togglePinProjectPostAction } from "@/actions/project-posts";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ postId: string }> };

/** Toggle pin on a project post. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { postId } = await params;
  return runAction(() => togglePinProjectPostAction(postId));
}
