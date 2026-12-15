import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { getEmployeeLeaderboard } from "@/lib/queries/leaderboard";

export const dynamic = "force-dynamic";

/** Same XP/points dataset as the web leaderboard. */
export async function GET(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  void request;
  return runAction(() => getEmployeeLeaderboard());
}
