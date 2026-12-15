import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Public, non-secret mobile auth configuration. */
export async function GET() {
  return NextResponse.json({
    passwordLoginEnabled: process.env.MOBILE_PASSWORD_LOGIN_ENABLED === "true",
    googleLoginEnabled: Boolean(process.env.GOOGLE_MOBILE_CLIENT_IDS),
  });
}
