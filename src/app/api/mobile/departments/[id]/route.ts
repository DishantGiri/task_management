import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { deleteDepartmentAction, updateDepartmentAction } from "@/actions/employees";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** ADMIN: update or delete a department. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => updateDepartmentAction({ ...body, id }));
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  return runAction(() => deleteDepartmentAction(id));
}
