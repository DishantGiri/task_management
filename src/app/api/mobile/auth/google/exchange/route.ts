import { NextRequest } from "next/server";
import { z } from "zod";
import { deviceFrom, issueSessionResponse } from "@/lib/mobile/auth-response";
import { consumeHandoffCode } from "@/lib/mobile/google-handoff";
import { apiError, readJson } from "@/lib/mobile/http";
import { clientIp, rateLimit } from "@/lib/mobile/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({
  code: z.string().min(20).max(256),
  codeVerifier: z.string().min(43).max(128),
});

/**
 * POST /api/mobile/auth/google/exchange
 * Exchanges a single-use, PKCE-bound handoff code (issued by /google/callback)
 * for a full mobile session (accessToken + refreshToken + user profile).
 */
export async function POST(request: NextRequest) {
  const limit = rateLimit(`mobile-google-exchange:ip:${clientIp(request.headers)}`, 30, 15 * 60_000);
  if (!limit.allowed) {
    return apiError("RATE_LIMITED", "Too many sign-in attempts. Try again later.", 429, {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  const body = await readJson(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION", "Missing or invalid sign-in exchange payload.", 400);
  }

  const userId = consumeHandoffCode(parsed.data.code, parsed.data.codeVerifier);
  if (!userId) {
    return apiError("UNAUTHORIZED", "Sign-in code expired or invalid. Please try again.", 401);
  }

  return issueSessionResponse(userId, "google", deviceFrom(body));
}
