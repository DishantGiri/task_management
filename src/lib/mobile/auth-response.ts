import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createMobileSession, type DeviceInfo } from "@/lib/mobile/tokens";
import { apiError } from "@/lib/mobile/http";

/** Loads the public profile used in every mobile auth response. */
export async function loadMobileProfile(userId: string) {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      designation: true,
      avatarUrl: true,
      googleAvatarUrl: true,
      departmentId: true,
      department: { select: { name: true } },
    },
  });
  if (!u) return null;
  const { department, ...rest } = u;
  return { ...rest, departmentName: department?.name ?? null };
}

/**
 * Issues a session for an authenticated identity. INACTIVE accounts are
 * refused. PENDING / INVITED accounts receive a session so the app can show
 * and refresh the approval screen, but every workspace API still rejects
 * them (getCurrentUser requires ACTIVE).
 */
export async function issueSessionResponse(
  userId: string,
  provider: "password" | "google",
  device: DeviceInfo
) {
  const user = await loadMobileProfile(userId);
  if (!user) return apiError("UNAUTHORIZED", "Account not found.", 401);
  if (user.status === "INACTIVE") {
    return apiError(
      "ACCOUNT_INACTIVE",
      "This account has been deactivated. Contact your administrator.",
      403
    );
  }
  const session = await createMobileSession(userId, provider, device);
  return NextResponse.json({
    accessToken: session.accessToken,
    accessTokenExpiresAt: session.accessTokenExpiresAt,
    refreshToken: session.refreshToken,
    user,
  });
}

export function deviceFrom(body: unknown): DeviceInfo {
  const d = (body as { device?: Record<string, unknown> } | null)?.device ?? {};
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    deviceName: str(d.deviceName),
    platform: str(d.platform),
    appVersion: str(d.appVersion),
  };
}
