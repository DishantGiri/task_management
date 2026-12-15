import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { createMilestoneAction } from "@/actions/milestones";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Create a milestone. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => createMilestoneAction({ ...body, projectId: id }), 201);
}
