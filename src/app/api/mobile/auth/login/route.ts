import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, readJson } from "@/lib/mobile/http";
import { clientIp, rateLimit } from "@/lib/mobile/rate-limit";
import { deviceFrom, issueSessionResponse } from "@/lib/mobile/auth-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(191),
  password: z.string().min(1).max(200),
});

// A real bcrypt hash used to keep response timing uniform for unknown emails.
const DUMMY_HASH = "$2b$12$HWL65lR8vXK1b4/5cpT6uuANerFxve6oIdyXo1o6WIU1eUDpcm1na";

/**
 * POST /api/mobile/auth/login
 * Email + password sign-in for accounts that have a password set by an
 * administrator. Disabled unless MOBILE_PASSWORD_LOGIN_ENABLED=true, because
 * the website itself only offers Google sign-in.
 */
export async function POST(request: NextRequest) {
  if (process.env.MOBILE_PASSWORD_LOGIN_ENABLED !== "true") {
    return apiError("FORBIDDEN", "Password sign-in is not enabled. Use Google.", 403);
  }

  const ip = clientIp(request.headers);
  const ipLimit = rateLimit(`mobile-login:ip:${ip}`, 20, 15 * 60_000);
  if (!ipLimit.allowed) {
    return apiError("RATE_LIMITED", "Too many sign-in attempts. Try again later.", 429, {
      retryAfterSeconds: ipLimit.retryAfterSeconds,
    });
  }

  const body = await readJson(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION", "Enter a valid email and password.", 400);
  }
  const { email, password } = parsed.data;

  const emailLimit = rateLimit(`mobile-login:email:${email}`, 8, 15 * 60_000);
  if (!emailLimit.allowed) {
    return apiError("RATE_LIMITED", "Too many sign-in attempts. Try again later.", 429, {
      retryAfterSeconds: emailLimit.retryAfterSeconds,
    });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true },
  });

  // Accounts created through Google have no password: never match them.
  const hash = user?.passwordHash || DUMMY_HASH;
  const valid = await bcrypt.compare(password, hash).catch(() => false);
  if (!user || !user.passwordHash || !valid) {
    return apiError("UNAUTHORIZED", "Incorrect email or password.", 401);
  }

  return issueSessionResponse(user.id, "password", deviceFrom(body));
}
