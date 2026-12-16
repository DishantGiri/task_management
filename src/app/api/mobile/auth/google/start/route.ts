import { NextRequest, NextResponse } from "next/server";
import {
  getGoogleCallbackUrl,
  getWebGoogleCredentials,
  isAllowedMobileRedirect,
  isValidCodeChallenge,
  signOAuthState,
} from "@/lib/mobile/google-handoff";
import { apiError } from "@/lib/mobile/http";
import { clientIp, rateLimit } from "@/lib/mobile/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/mobile/auth/google/start
 * Starts Google OAuth for the mobile app using the server's Web OAuth client
 * and a verified HTTPS callback URL (works on Android, iOS, and Expo Go).
 */
export async function GET(request: NextRequest) {
  const limit = rateLimit(`mobile-google-start:ip:${clientIp(request.headers)}`, 40, 15 * 60_000);
  if (!limit.allowed) {
    return apiError("RATE_LIMITED", "Too many sign-in attempts. Try again later.", 429, {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }

  const creds = getWebGoogleCredentials();
  if (!creds.configured) {
    return apiError("SERVER_ERROR", "Google sign-in is not configured on the server.", 503);
  }

  const sp = request.nextUrl.searchParams;
  const redirectUri = sp.get("redirect_uri");
  const codeChallenge = sp.get("code_challenge");

  if (!isAllowedMobileRedirect(redirectUri)) {
    return apiError("VALIDATION", "Unsupported mobile redirect URI.", 400);
  }
  if (!isValidCodeChallenge(codeChallenge)) {
    return apiError("VALIDATION", "Invalid PKCE code_challenge.", 400);
  }

  const state = await signOAuthState({ redirectUri, codeChallenge });

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", creds.clientId);
  googleAuthUrl.searchParams.set("redirect_uri", getGoogleCallbackUrl());
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("prompt", "select_account");
  googleAuthUrl.searchParams.set("state", state);

  return NextResponse.redirect(googleAuthUrl.toString(), 302);
}
