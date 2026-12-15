import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { createProjectCustomFieldAction } from "@/actions/custom-fields";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Create a project custom field. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => createProjectCustomFieldAction({ ...body, projectId: id }), 201);
}
