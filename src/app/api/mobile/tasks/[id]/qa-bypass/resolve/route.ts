import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { resolveQaBypassFlagAction } from "@/actions/tasks";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Resolve a QA-bypass flag. Permission enforced by the action. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  if (body.resolution !== "APPROVE" && body.resolution !== "REOPEN_FOR_QA") {
    return apiError("VALIDATION", "resolution must be APPROVE or REOPEN_FOR_QA", 400);
  }
  const resolution = body.resolution;
  return runAction(() => resolveQaBypassFlagAction(id, resolution));
}
