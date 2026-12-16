import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Public, non-secret mobile auth configuration. */
export async function GET() {
  const hasWebGoogle = Boolean(
    (process.env.CLIENT_ID || process.env.GOOGLE_CLIENT_ID) &&
      (process.env.CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET)
  );
  return NextResponse.json({
    passwordLoginEnabled: process.env.MOBILE_PASSWORD_LOGIN_ENABLED === "true",
    googleLoginEnabled: Boolean(process.env.GOOGLE_MOBILE_CLIENT_IDS) || hasWebGoogle,
  });
}
