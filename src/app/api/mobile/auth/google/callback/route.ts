import { NextRequest, NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { provisionGoogleUser } from "@/lib/auth";
import {
  appendQuery,
  getGoogleCallbackUrl,
  getWebGoogleCredentials,
  issueHandoffCode,
  verifyOAuthState,
} from "@/lib/mobile/google-handoff";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

function htmlError(message: string, status = 400) {
  return new NextResponse(
    `<!doctype html><html><body style="font-family:-apple-system,sans-serif;background:#090A0C;color:#F4F6FA;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center"><div><h2 style="margin:0 0 8px">Sign-in failed</h2><p style="color:#9CA3AF;margin:0">${message}</p></div></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

/**
 * GET /api/mobile/auth/google/callback
 * Google redirects here after user consent. Exchanges the code server-side,
 * verifies Google's ID token, provisions the Taskquay account, and redirects
 * back to the mobile app with a 60s single-use PKCE handoff code.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const rawState = sp.get("state");
  const googleError = sp.get("error");
  const googleCode = sp.get("code");

  if (!rawState) {
    return htmlError("Missing OAuth state. Please close this window and try again.");
  }

  const state = await verifyOAuthState(rawState);
  if (!state) {
    return htmlError("Sign-in link expired or invalid. Please close this window and try again.");
  }

  if (googleError) {
    return NextResponse.redirect(
      appendQuery(state.redirectUri, { error: googleError.slice(0, 64) }),
      302
    );
  }

  if (!googleCode) {
    return NextResponse.redirect(
      appendQuery(state.redirectUri, { error: "missing_code" }),
      302
    );
  }

  const creds = getWebGoogleCredentials();
  if (!creds.configured) {
    return NextResponse.redirect(
      appendQuery(state.redirectUri, { error: "server_not_configured" }),
      302
    );
  }

  // Exchange authorization code with Google
  let tokenData: { id_token?: string; access_token?: string };
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: googleCode,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: getGoogleCallbackUrl(),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) {
      return NextResponse.redirect(
        appendQuery(state.redirectUri, { error: "token_exchange_failed" }),
        302
      );
    }
    tokenData = (await tokenRes.json()) as { id_token?: string; access_token?: string };
  } catch {
    return NextResponse.redirect(
      appendQuery(state.redirectUri, { error: "google_unreachable" }),
      302
    );
  }

  if (!tokenData.id_token) {
    return NextResponse.redirect(
      appendQuery(state.redirectUri, { error: "missing_id_token" }),
      302
    );
  }

  let claims: { email?: unknown; email_verified?: unknown; name?: unknown; picture?: unknown };
  try {
    const { payload } = await jwtVerify(tokenData.id_token, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: creds.clientId,
    });
    claims = payload as typeof claims;
  } catch {
    return NextResponse.redirect(
      appendQuery(state.redirectUri, { error: "invalid_id_token" }),
      302
    );
  }

  if (typeof claims.email !== "string" || claims.email_verified !== true) {
    return NextResponse.redirect(
      appendQuery(state.redirectUri, { error: "email_unverified" }),
      302
    );
  }

  let userId: string;
  try {
    userId = await provisionGoogleUser({
      email: claims.email,
      name: typeof claims.name === "string" ? claims.name : null,
      picture: typeof claims.picture === "string" ? claims.picture : null,
      accessToken: tokenData.access_token ?? null,
    });
  } catch {
    return NextResponse.redirect(
      appendQuery(state.redirectUri, { error: "account_provision_failed" }),
      302
    );
  }

  const handoffCode = issueHandoffCode(userId, state.codeChallenge);
  return NextResponse.redirect(
    appendQuery(state.redirectUri, { code: handoffCode }),
    302
  );
}
