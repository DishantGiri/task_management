import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { deleteProjectCustomFieldAction, updateProjectCustomFieldAction } from "@/actions/custom-fields";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Update or delete a custom field. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => updateProjectCustomFieldAction({ ...body, id }));
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  return runAction(() => deleteProjectCustomFieldAction(id));
}
