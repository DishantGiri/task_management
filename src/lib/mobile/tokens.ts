import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";

/**
 * Mobile (Expo) token model
 * ─────────────────────────
 * • Access token: HS256 JWT, 15 minutes, carries `sub` (user id) and `sid`
 *   (MobileSession id). Kept in memory on the device.
 * • Refresh token: 48 random bytes (base64url), 30 days, rotated on every use.
 *   Only its SHA-256 hash is stored. Presenting an already-rotated token
 *   revokes the whole session (refresh-token reuse detection).
 *
 * The signing key is derived from MOBILE_JWT_SECRET, or from AUTH_SECRET with
 * a fixed label so the mobile key never equals the NextAuth key.
 */

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const REUSE_GRACE_MS = 30_000;
const ISSUER = "taskquay";
const AUDIENCE = "taskquay-mobile";

function signingKey(): Uint8Array {
  const base = process.env.MOBILE_JWT_SECRET || process.env.AUTH_SECRET;
  if (!base || base.length < 32) {
    // Refuse to issue tokens with a weak or missing secret.
    throw new Error("MOBILE_AUTH_NOT_CONFIGURED");
  }
  return new Uint8Array(
    createHmac("sha256", base).update("taskquay-mobile-access-v1").digest()
  );
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function signAccessToken(userId: string, sessionId: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + ACCESS_TOKEN_TTL_SECONDS;
  const token = await new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(signingKey());
  return { token, expiresAt: expiresAt * 1000 };
}

/**
 * Verifies a Bearer access token and the server-side session behind it.
 * Returns the user id, or null for any invalid, expired or revoked token.
 */
export async function verifyAccessToken(
  token: string
): Promise<{ userId: string; sessionId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, signingKey(), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
    });
    const userId = payload.sub;
    const sessionId = typeof payload.sid === "string" ? payload.sid : null;
    if (!userId || !sessionId) return null;

    // Server-side revocation: a logged-out or revoked session stops working
    // immediately rather than at access-token expiry.
    const session = await prisma.mobileSession.findUnique({
      where: { id: sessionId },
      select: { userId: true, revokedAt: true, expiresAt: true },
    });
    if (
      !session ||
      session.userId !== userId ||
      session.revokedAt ||
      session.expiresAt.getTime() < Date.now()
    ) {
      return null;
    }
    return { userId, sessionId };
  } catch {
    return null;
  }
}

export interface DeviceInfo {
  deviceName?: string | null;
  platform?: string | null;
  appVersion?: string | null;
}

export async function createMobileSession(
  userId: string,
  provider: "password" | "google",
  device: DeviceInfo
) {
  const refreshToken = newRefreshToken();
  const session = await prisma.mobileSession.create({
    data: {
      userId,
      provider,
      refreshTokenHash: hashToken(refreshToken),
      deviceName: device.deviceName?.slice(0, 191) ?? null,
      platform: device.platform?.slice(0, 32) ?? null,
      appVersion: device.appVersion?.slice(0, 32) ?? null,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
    },
    select: { id: true },
  });
  const access = await signAccessToken(userId, session.id);
  return {
    sessionId: session.id,
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken,
  };
}

export type RefreshResult =
  | {
      ok: true;
      userId: string;
      accessToken: string;
      accessTokenExpiresAt: number;
      refreshToken: string;
    }
  | { ok: false; reason: "invalid" | "reused" | "expired" };

export async function rotateRefreshToken(rawToken: string): Promise<RefreshResult> {
  const hash = hashToken(rawToken);
  const session = await prisma.mobileSession.findUnique({
    where: { refreshTokenHash: hash },
  });

  if (!session) {
    // Reuse detection: a rotated-out token was presented again. Someone may
    // hold a stolen copy, so the whole session is revoked.
    const reused = await prisma.mobileSession.findFirst({
      where: { previousTokenHash: hash, revokedAt: null },
      select: { id: true, lastUsedAt: true },
    });
    // A replay seconds after rotation is almost always the same device racing
    // itself (two refreshes in flight, or a retry after a lost response). Refuse
    // it, but keep the session alive for the request that got the new token.
    if (reused && Date.now() - reused.lastUsedAt.getTime() < REUSE_GRACE_MS) {
      return { ok: false, reason: "invalid" };
    }
    if (reused) {
      await prisma.mobileSession.update({
        where: { id: reused.id },
        data: { revokedAt: new Date() },
      });
      return { ok: false, reason: "reused" };
    }
    return { ok: false, reason: "invalid" };
  }

  if (session.revokedAt) return { ok: false, reason: "invalid" };
  if (session.expiresAt.getTime() < Date.now()) return { ok: false, reason: "expired" };

  const next = newRefreshToken();
  // Conditional update on the current hash: two concurrent refreshes with the
  // same token cannot both succeed.
  const updated = await prisma.mobileSession.updateMany({
    where: { id: session.id, refreshTokenHash: hash, revokedAt: null },
    data: {
      refreshTokenHash: hashToken(next),
      previousTokenHash: hash,
      lastUsedAt: new Date(),
    },
  });
  if (updated.count !== 1) return { ok: false, reason: "invalid" };

  const access = await signAccessToken(session.userId, session.id);
  return {
    ok: true,
    userId: session.userId,
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken: next,
  };
}

export async function revokeMobileSession(sessionId: string) {
  await prisma.$transaction([
    prisma.mobilePushToken.deleteMany({ where: { sessionId } }),
    prisma.mobileSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
}

/** Revokes every mobile session of a user (used when an account is deactivated). */
export async function revokeAllMobileSessions(userId: string) {
  await prisma.$transaction([
    prisma.mobilePushToken.deleteMany({ where: { userId } }),
    prisma.mobileSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
}
