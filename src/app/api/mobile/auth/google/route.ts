import { NextRequest } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { provisionGoogleUser } from "@/lib/auth";
import { apiError, readJson } from "@/lib/mobile/http";
import { clientIp, rateLimit } from "@/lib/mobile/rate-limit";
import { deviceFrom, issueSessionResponse } from "@/lib/mobile/auth-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

const schema = z.object({
  idToken: z.string().min(20).max(8192),
  accessToken: z.string().max(4096).optional().nullable(),
});

/**
 * POST /api/mobile/auth/google
 * The app runs Google OAuth (authorization code + PKCE, via
 * expo-auth-session) and sends the resulting ID token. The token signature,
 * issuer, audience (our registered iOS/Android/web client IDs) and
 * email_verified are checked here; the account is then provisioned through
 * the same provisionGoogleUser() the website uses.
 */
export async function POST(request: NextRequest) {
  const audiences = (process.env.GOOGLE_MOBILE_CLIENT_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (audiences.length === 0) {
    return apiError("SERVER_ERROR", "Google sign-in is not configured for mobile.", 503);
  }

  const limit = rateLimit(`mobile-google:ip:${clientIp(request.headers)}`, 30, 15 * 60_000);
  if (!limit.allowed) {
    return apiError("RATE_LIMITED", "Too many sign-in attempts. Try again later.", 429, {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  const body = await readJson(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return apiError("VALIDATION", "Missing Google credential.", 400);

  let claims: { email?: unknown; email_verified?: unknown; name?: unknown; picture?: unknown };
  try {
    const { payload } = await jwtVerify(parsed.data.idToken, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: audiences,
    });
    claims = payload as typeof claims;
  } catch {
    return apiError("UNAUTHORIZED", "Google sign-in could not be verified.", 401);
  }

  if (typeof claims.email !== "string" || claims.email_verified !== true) {
    return apiError("UNAUTHORIZED", "Your Google email address is not verified.", 401);
  }

  const userId = await provisionGoogleUser({
    email: claims.email,
    name: typeof claims.name === "string" ? claims.name : null,
    picture: typeof claims.picture === "string" ? claims.picture : null,
    accessToken: parsed.data.accessToken ?? null,
  });

  return issueSessionResponse(userId, "google", deviceFrom(body));
}
