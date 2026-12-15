import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { reactToSocialPost } from "@/actions/social";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Set, change or clear (emoji: null) my single reaction on a post. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  const emoji = typeof body.emoji === "string" ? body.emoji : null;
  return runAction(() => reactToSocialPost(id, emoji));
}
