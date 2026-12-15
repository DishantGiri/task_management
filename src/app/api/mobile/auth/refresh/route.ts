import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, readJson } from "@/lib/mobile/http";
import { clientIp, rateLimit } from "@/lib/mobile/rate-limit";
import { revokeMobileSession, rotateRefreshToken, hashToken } from "@/lib/mobile/tokens";
import { loadMobileProfile } from "@/lib/mobile/auth-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({ refreshToken: z.string().min(20).max(512) });

/** POST /api/mobile/auth/refresh — rotates the refresh token. */
export async function POST(request: NextRequest) {
  const limit = rateLimit(`mobile-refresh:ip:${clientIp(request.headers)}`, 120, 15 * 60_000);
  if (!limit.allowed) {
    return apiError("RATE_LIMITED", "Too many requests.", 429, {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) return apiError("UNAUTHORIZED", "Session expired.", 401);

  const result = await rotateRefreshToken(parsed.data.refreshToken);
  if (!result.ok) return apiError("UNAUTHORIZED", "Session expired. Sign in again.", 401);

  const user = await loadMobileProfile(result.userId);
  if (!user || user.status === "INACTIVE") {
    const session = await prisma.mobileSession.findUnique({
      where: { refreshTokenHash: hashToken(result.refreshToken) },
      select: { id: true },
    });
    if (session) await revokeMobileSession(session.id);
    return apiError("ACCOUNT_INACTIVE", "This account has been deactivated.", 403);
  }

  return NextResponse.json({
    accessToken: result.accessToken,
    accessTokenExpiresAt: result.accessTokenExpiresAt,
    refreshToken: result.refreshToken,
    user,
  });
}
