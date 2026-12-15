import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { deleteOfficeHolidayAction } from "@/actions/holidays";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** ADMIN: delete a holiday. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  return runAction(() => deleteOfficeHolidayAction(id));
}
