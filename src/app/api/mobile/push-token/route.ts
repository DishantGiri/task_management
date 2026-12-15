import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyAccessToken } from "@/lib/mobile/tokens";
import { apiError, readJson, requireMobileUser } from "@/lib/mobile/http";

export const dynamic = "force-dynamic";

const schema = z.object({
  token: z
    .string()
    .min(10)
    .max(255)
    .regex(/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/, "Expected an Expo push token"),
  platform: z.enum(["ios", "android"]),
});

async function currentSessionId(): Promise<string | null> {
  const authorization = (await headers()).get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  return (await verifyAccessToken(token))?.sessionId ?? null;
}

/**
 * POST /api/mobile/push-token { token, platform }
 * Registers (or moves) an Expo push token to the signed-in user and the
 * current mobile session, so logout removes it.
 */
export async function POST(request: NextRequest) {
  const user = await requireMobileUser();
  if (user instanceof NextResponse) return user;
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) {
    return apiError("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid token", 400);
  }
  const sessionId = await currentSessionId();
  await prisma.mobilePushToken.upsert({
    where: { token: parsed.data.token },
    create: { token: parsed.data.token, platform: parsed.data.platform, userId: user.id, sessionId },
    update: { platform: parsed.data.platform, userId: user.id, sessionId },
  });
  return NextResponse.json({ success: true });
}

/** DELETE /api/mobile/push-token { token } — only removes my own token. */
export async function DELETE(request: NextRequest) {
  const user = await requireMobileUser();
  if (user instanceof NextResponse) return user;
  const body = await readJson<{ token?: unknown }>(request);
  if (typeof body?.token !== "string") return apiError("VALIDATION", "token is required", 400);
  await prisma.mobilePushToken.deleteMany({ where: { token: body.token, userId: user.id } });
  return NextResponse.json({ success: true });
}
