import crypto from "node:crypto";
import { sendExpoPushToUser } from "@/lib/notifications/expo-push";
import * as webpush from "web-push";
import { prisma } from "@/lib/prisma";

const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || "";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "";
const VAPID_SUBJECT =
  process.env.VAPID_SUBJECT || "mailto:admin@taskquay.com";

const NOTIFICATION_WEBHOOK_URL = process.env.NOTIFICATION_WEBHOOK_URL || "";
const NOTIFICATION_WEBHOOK_SECRET = process.env.NOTIFICATION_WEBHOOK_SECRET || "";

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return false;
  if (!vapidConfigured) {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    vapidConfigured = true;
  }
  return true;
}

export function getPublicVapidKey(): string {
  return VAPID_PUBLIC_KEY;
}

/**
 * Sends a Web Push notification to all registered browser Service Workers
 * for a user — works even when the browser is minimized or completely closed.
 */
export async function sendWebPushToUser(params: {
  userId: string;
  id: string;
  title: string;
  body: string;
  link?: string | null;
  /** "chat" | "call" route to the app's Messages / Calls channels. */
  category?: "chat" | "call" | "notification";
  /** Extra fields for the native app only (e.g. call details). */
  data?: Record<string, string | number | boolean | null>;
}): Promise<void> {
  // Native app devices receive the same notification through Expo push.
  const mobile = sendExpoPushToUser(params);

  if (!ensureVapidConfigured()) {
    await mobile;
    return;
  }

  const subs = await prisma.pushSubscription.findMany({
    where: { userId: params.userId },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });
  if (subs.length === 0) {
    await mobile;
    return;
  }

  const payload = JSON.stringify({
    id: params.id,
    title: params.title,
    body: params.body,
    link: params.link || "/inbox",
  });

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          { TTL: 60 * 60 * 12 }
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        // Clean up expired / revoked browser subscriptions automatically
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription
            .delete({ where: { id: sub.id } })
            .catch(() => {});
        }
      }
    })
  );
  await mobile;
}

/**
 * Dispatches an outbound webhook (compatible with Slack, Discord, Google Chat,
 * n8n, Zapier, or any custom endpoint) when NOTIFICATION_WEBHOOK_URL is set.
 */
export async function sendNotificationWebhook(params: {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  createdAt: string;
}): Promise<void> {
  if (!NOTIFICATION_WEBHOOK_URL) return;

  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    "https://taskquay.com"
  ).replace(/\/+$/, "");

  const normalizedWebhook = NOTIFICATION_WEBHOOK_URL.replace(/\/+$/, "");
  if (
    normalizedWebhook === `${baseUrl}/api/webhooks/notifications` ||
    normalizedWebhook.endsWith("/api/webhooks/notifications")
  ) {
    return;
  }

  const fullLink = params.link
    ? params.link.startsWith("http")
      ? params.link
      : `${baseUrl}${params.link}`
    : `${baseUrl}/inbox`;

  const body = JSON.stringify({
    event: "notification.created",
    text: `*${params.title}*\n${params.message}\n${fullLink}`,
    content: `**${params.title}**\n${params.message}\n${fullLink}`,
    data: {
      id: params.id,
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: fullLink,
      createdAt: params.createdAt,
    },
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Taskquay-Event": "notification.created",
    "X-Lakshya-Event": "notification.created",
  };

  if (NOTIFICATION_WEBHOOK_SECRET) {
    const signature = crypto
      .createHmac("sha256", NOTIFICATION_WEBHOOK_SECRET)
      .update(body)
      .digest("hex");
    headers["X-Taskquay-Signature"] = `sha256=${signature}`;
    headers["X-Lakshya-Signature"] = `sha256=${signature}`;
  }

  try {
    await fetch(NOTIFICATION_WEBHOOK_URL, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-blocking: never fail primary mutations if external webhook is slow/offline
  }
}
