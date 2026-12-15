import { NextResponse } from "next/server";
import { getCurrentUser, type SessionUser } from "@/lib/permissions";

/**
 * Shared helpers for /api/mobile/* wrappers. Every wrapper authenticates
 * (cookie or Bearer, via getCurrentUser) and then calls the same server
 * action the website uses, so permission checks live in one place.
 */

export type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "RATE_LIMITED"
  | "CONFLICT"
  | "ACCOUNT_PENDING"
  | "ACCOUNT_INACTIVE"
  | "SERVER_ERROR";

export function apiError(
  code: ApiErrorCode,
  message: string,
  status: number,
  extra?: Record<string, unknown>
) {
  return NextResponse.json({ error: message, code, ...extra }, { status });
}

export async function requireMobileUser(): Promise<SessionUser | NextResponse> {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", "Unauthorized", 401);
  return user;
}

export async function readJson<T = unknown>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Runs a server action and maps its result onto HTTP:
 *  • `{ error }`                 → 400 (403 when the message reads as a permission error)
 *  • thrown UNAUTHORIZED/FORBIDDEN → 401 / 403
 *  • anything else                → 200 with the action's own result
 */
export async function runAction<T>(
  fn: () => Promise<T>,
  successStatus = 200
): Promise<NextResponse> {
  try {
    const result = await fn();
    if (
      result &&
      typeof result === "object" &&
      "error" in result &&
      (result as { error?: unknown }).error
    ) {
      const message = String((result as { error: unknown }).error);
      // Optimistic-concurrency conflicts (e.g. shared notes) keep their payload.
      if ((result as { conflict?: unknown }).conflict === true) {
        return NextResponse.json({ ...(result as object), code: "CONFLICT" }, { status: 409 });
      }
      const forbidden = /permission|not allowed|only (admins|managers|the)|forbidden|do not have access/i.test(
        message
      );
      return apiError(forbidden ? "FORBIDDEN" : "VALIDATION", message, forbidden ? 403 : 400);
    }
    return NextResponse.json(result ?? { success: true }, { status: successStatus });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Request failed";
    if (message === "UNAUTHORIZED") return apiError("UNAUTHORIZED", "Unauthorized", 401);
    if (message === "FORBIDDEN") return apiError("FORBIDDEN", "Forbidden", 403);
    if (/not found/i.test(message)) return apiError("NOT_FOUND", message, 404);
    // Next.js redirect()/notFound() throw special errors; never leak stack traces.
    console.error("[mobile-api]", message);
    return apiError("SERVER_ERROR", "Something went wrong. Please try again.", 500);
  }
}

export function publicUser(user: SessionUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    designation: user.designation,
    avatarUrl: user.avatarUrl,
    googleAvatarUrl: user.googleAvatarUrl ?? null,
    departmentId: user.departmentId,
    departmentName: user.departmentName,
  };
}
