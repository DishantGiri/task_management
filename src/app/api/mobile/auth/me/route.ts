import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/permissions";
import { apiError, publicUser } from "@/lib/mobile/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/mobile/auth/me
 * Uses getAuthenticatedUser (not getCurrentUser) so PENDING accounts can see
 * their own approval status. It returns nothing else about the workspace.
 */
export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) return apiError("UNAUTHORIZED", "Unauthorized", 401);
  return NextResponse.json({ user: publicUser(user) });
}
