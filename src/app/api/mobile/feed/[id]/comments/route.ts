import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { commentOnSocialPost, getSocialComments } from "@/actions/social";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Paginated comments; add a comment or a reply (parentId). */
export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  return runAction(() => getSocialComments(id, request.nextUrl.searchParams.get("cursor") ?? undefined));
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  if (typeof body.content !== "string") return apiError("VALIDATION", "content is required", 400);
  const parentId = typeof body.parentId === "string" ? body.parentId : null;
  return runAction(() => commentOnSocialPost(id, body.content as string, parentId), 201);
}
