import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { getSocialPosts, publishSocialPost } from "@/actions/social";

export const dynamic = "force-dynamic";

/** Social feed list (cursor-paginated) and publish. Wraps getSocialPosts / publishSocialPost. */
export async function GET(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  void auth;
  const sp = request.nextUrl.searchParams;
  return runAction(() =>
    getSocialPosts({
      cursor: sp.get("cursor") ?? undefined,
      category: sp.get("category") ?? undefined,
      postId: sp.get("postId") ?? undefined,
    })
  );
}

export async function POST(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => publishSocialPost(body), 201);
}
