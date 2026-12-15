import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { updateProfileAction } from "@/actions/employees";

export const dynamic = "force-dynamic";

/** Update my name, designation, avatar. */
export async function PATCH(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => updateProfileAction(body));
}
