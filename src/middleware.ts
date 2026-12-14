import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig, SESSION_COOKIE_NAME } from "@/lib/auth/auth.config";

const { auth } = NextAuth(authConfig);

function clearLegacyCookies(res: NextResponse) {
  res.cookies.delete("authjs.session-token");
  res.cookies.delete("__Secure-authjs.session-token");
  res.cookies.delete("next-auth.session-token");
  return res;
}

export default auth((req) => {
  // Canonicalize www.taskquay.com -> https://taskquay.com so OAuth popup,
  // session cookies, and notification permissions share one exact origin.
  const requestHost = (
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    req.nextUrl.hostname
  )
    .toLowerCase()
    .split(":")[0];

  if (requestHost === "www.taskquay.com") {
    return NextResponse.redirect(
      new URL(
        `${req.nextUrl.pathname}${req.nextUrl.search}`,
        "https://taskquay.com"
      ),
      308
    );
  }

  const isLoggedIn = !!(req.auth?.user?.id || req.auth?.user?.email);
  const { pathname, searchParams } = req.nextUrl;
  const isReauth = searchParams.get("reauth") === "1";

  const isAuthPage =
    pathname.startsWith("/login") || pathname.startsWith("/register");
  const isPopupAuthRoute =
    pathname.startsWith("/google-popup") ||
    pathname.startsWith("/popup-complete");
  const isApiRoute = pathname.startsWith("/api");
  const isPublicMeetRoute = pathname.startsWith("/meet/");

  if (isApiRoute || isPopupAuthRoute || isPublicMeetRoute) {
    return clearLegacyCookies(NextResponse.next());
  }

  // Public landing page for signed-out visitors; signed-in users go straight to work.
  if (pathname === "/") {
    if (isLoggedIn) {
      return clearLegacyCookies(
        NextResponse.redirect(new URL("/dashboard", req.nextUrl))
      );
    }
    return clearLegacyCookies(NextResponse.next());
  }

  if (isAuthPage) {
    if (isReauth) {
      const res = NextResponse.next();
      res.cookies.delete(SESSION_COOKIE_NAME);
      return clearLegacyCookies(res);
    }
    if (isLoggedIn) {
      return clearLegacyCookies(
        NextResponse.redirect(new URL("/dashboard", req.nextUrl))
      );
    }
    return clearLegacyCookies(NextResponse.next());
  }

  if (!isLoggedIn) {
    return clearLegacyCookies(
      NextResponse.redirect(new URL("/login", req.nextUrl))
    );
  }

  return clearLegacyCookies(NextResponse.next());
});

export const config = {
  matcher: [
    "/((?!api/auth|api/time|api/hrms|api/webhooks|_next/static|_next/image|favicon.ico|sw\\.js|robots\\.txt|sitemap\\.xml|manifest\\.webmanifest|opengraph-image|twitter-image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|wav|ogg)$).*)",
  ],
};
