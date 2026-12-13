import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { NotificationType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createNotification, getCurrentUser } from "@/lib/permissions";

const VALID_NOTIFICATION_TYPES = new Set<NotificationType>([
  "TASK_ASSIGNED",
  "TASK_UPDATED",
  "COMMENT_ADDED",
  "MENTION",
  "DEADLINE_APPROACHING",
  "PROJECT_ADDED",
  "POKE",
  "MEETING",
]);

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function authorizeWebhookRequest(
  request: NextRequest,
  rawBody: string
): Promise<boolean> {
  const webhookSecret = process.env.NOTIFICATION_WEBHOOK_SECRET || "";
  const cronSecret = process.env.CRON_SECRET || "";

  // 1. HMAC-SHA256 signature verification
  const sigHeader =
    request.headers.get("x-taskquay-signature") ||
    request.headers.get("x-lakshya-signature") ||
    "";
  if (webhookSecret && sigHeader) {
    const expected = `sha256=${crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex")}`;
    if (safeEqual(sigHeader, expected)) {
      return true;
    }
  }

  // 2. Bearer token authentication
  const authHeader = request.headers.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (webhookSecret && safeEqual(token, webhookSecret)) return true;
    if (cronSecret && safeEqual(token, cronSecret)) return true;
  }

  // 3. Authenticated Admin session
  const user = await getCurrentUser();
  return user?.role === "ADMIN";
}

function sanitizeLink(rawLink: unknown): string | null {
  if (typeof rawLink !== "string") return null;
  const trimmed = rawLink.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) return trimmed.slice(0, 500);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // invalid url
  }
  return null;
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const authorized = await authorizeWebhookRequest(request, rawBody);
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody || "{}") as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const title =
    typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
  const message =
    typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";

  if (!title || !message) {
    return NextResponse.json(
      { error: "Both title and message are required." },
      { status: 400 }
    );
  }

  const rawType = typeof body.type === "string" ? body.type.trim() : "";
  const type: NotificationType = VALID_NOTIFICATION_TYPES.has(
    rawType as NotificationType
  )
    ? (rawType as NotificationType)
    : "TASK_UPDATED";

  const link = sanitizeLink(body.link);
  const taskId =
    typeof body.taskId === "string" && body.taskId.trim()
      ? body.taskId.trim()
      : null;

  // Collect recipient identifiers (userId, email, and/or recipients[])
  const candidateTokens = new Set<string>();
  if (typeof body.userId === "string" && body.userId.trim()) {
    candidateTokens.add(body.userId.trim());
  }
  if (typeof body.email === "string" && body.email.trim()) {
    candidateTokens.add(body.email.trim().toLowerCase());
  }
  if (Array.isArray(body.recipients)) {
    for (const item of body.recipients) {
      if (typeof item === "string" && item.trim()) {
        candidateTokens.add(item.trim());
      }
    }
  }

  if (candidateTokens.size === 0) {
    return NextResponse.json(
      { error: "Provide at least one recipient (userId, email, or recipients)." },
      { status: 400 }
    );
  }

  const tokens = Array.from(candidateTokens);
  const emails = tokens
    .filter((t) => t.includes("@"))
    .map((t) => t.toLowerCase());
  const ids = tokens.filter((t) => !t.includes("@"));

  const users = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      OR: [
        ...(ids.length > 0 ? [{ id: { in: ids } }] : []),
        ...(emails.length > 0 ? [{ email: { in: emails } }] : []),
      ],
    },
    select: { id: true },
  });

  if (users.length === 0) {
    return NextResponse.json(
      { error: "No matching active recipients found." },
      { status: 404 }
    );
  }

  const created = await Promise.all(
    users.map((u) =>
      createNotification({
        userId: u.id,
        type,
        title,
        message,
        link,
        taskId,
      })
    )
  );

  const notificationIds = created
    .filter((n): n is NonNullable<typeof n> => Boolean(n))
    .map((n) => n.id);

  return NextResponse.json(
    {
      ok: true,
      delivered: notificationIds.length,
      notificationIds,
    },
    { status: 201 }
  );
}
