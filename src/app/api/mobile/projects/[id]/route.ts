import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { updateProjectAction } from "@/actions/projects";
import { getProjectDetailForUser } from "@/lib/mobile/projects";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Project detail (overview, members, milestones, posts, custom fields) and update. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  void request;
  const project = await getProjectDetailForUser(auth, id);
  if (project === "forbidden") return apiError("FORBIDDEN", "You do not have access to this project.", 403);
  if (!project) return apiError("NOT_FOUND", "Project not found", 404);
  return NextResponse.json({ data: project });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => updateProjectAction({ ...body, id }));
}
