import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { saveStickyLayoutAction } from "@/actions/sticky-notes";

export const dynamic = "force-dynamic";

/** Persist board positions (desktop coordinate space). */
export async function PUT(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  const items = Array.isArray(body.items) ? (body.items as { id: string; posX: number; posY: number; zIndex: number }[]) : [];
  return runAction(() => saveStickyLayoutAction(items));
}
