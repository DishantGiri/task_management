import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { addProjectMemberAction } from "@/actions/projects";
import type { ProjectMemberRole } from "@prisma/client";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Add a project member. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  if (typeof body.userId !== "string") return apiError("VALIDATION", "userId is required", 400);
  const role = (["LEAD", "MEMBER", "VIEWER"].includes(String(body.role)) ? body.role : "MEMBER") as ProjectMemberRole;
  return runAction(() => addProjectMemberAction(id, body.userId as string, role), 201);
}
