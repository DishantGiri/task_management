import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { getWorkspaceReferenceData } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Pickers: users, projects, tags, departments visible to me. */
export async function GET(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  void request;
  return runAction(() => getWorkspaceReferenceData(auth));
}
