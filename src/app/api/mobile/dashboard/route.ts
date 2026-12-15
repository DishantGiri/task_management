import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { getDashboardData } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Same data and metric definitions as the web dashboard (getDashboardData). */
export async function GET(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  void request;
  return runAction(() => getDashboardData(auth));
}
