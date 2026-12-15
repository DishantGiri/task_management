import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { changePasswordAction } from "@/actions/employees";

export const dynamic = "force-dynamic";

/** Change my password (accounts with a password). */
export async function POST(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => changePasswordAction(body));
}
