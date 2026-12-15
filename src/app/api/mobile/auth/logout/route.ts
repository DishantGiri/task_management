import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { readJson } from "@/lib/mobile/http";
import { hashToken, revokeMobileSession } from "@/lib/mobile/tokens";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/mobile/auth/logout { refreshToken }
 * Revokes the session and removes its push tokens. Always answers 200 so a
 * client can finish signing out even when its token is already invalid.
 */
export async function POST(request: NextRequest) {
  const body = await readJson<{ refreshToken?: unknown }>(request);
  const token = typeof body?.refreshToken === "string" ? body.refreshToken : null;
  if (token) {
    const session = await prisma.mobileSession.findUnique({
      where: { refreshTokenHash: hashToken(token) },
      select: { id: true },
    });
    if (session) await revokeMobileSession(session.id);
  }
  return NextResponse.json({ success: true });
}
