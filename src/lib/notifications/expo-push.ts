import { prisma } from "@/lib/prisma";

/**
 * Sends a notification to every registered Taskquay mobile device of a user
 * through the Expo Push Service. Invalid tokens (DeviceNotRegistered) are
 * removed. Lock-screen text follows the same title/body the web push uses;
 * the app's notification-privacy setting hides previews on the device.
 *
 * EXPO_ACCESS_TOKEN is optional (needed only when "enhanced push security"
 * is enabled for the Expo project).
 */
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export async function sendExpoPushToUser(params: {
  userId: string;
  id: string;
  title: string;
  body: string;
  link?: string | null;
  category?: string;
  data?: Record<string, string | number | boolean | null>;
}): Promise<void> {
  if (process.env.MOBILE_PUSH_DISABLED === "true") return;

  const tokens = await prisma.mobilePushToken
    .findMany({ where: { userId: params.userId }, select: { id: true, token: true } })
    .catch(() => []);
  if (tokens.length === 0) return;

  const unread = await prisma.notification
    .count({ where: { userId: params.userId, isRead: false } })
    .catch(() => undefined);

  const messages = tokens.map((t) => ({
    to: t.token,
    title: params.title,
    body: params.body,
    sound: "default",
    priority: "high",
    channelId: params.category === "call" ? "calls" : params.category === "chat" ? "chat" : "default",
    // iOS: calls break through Focus like a phone call would; keep them short-lived.
    ...(params.category === "call" ? { interruptionLevel: "time-sensitive", ttl: 45 } : {}),
    ...(typeof unread === "number" ? { badge: unread } : {}),
    data: { ...params.data, id: params.id, link: params.link || "/inbox", category: params.category ?? "notification" },
  }));

  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(process.env.EXPO_ACCESS_TOKEN
          ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` }
          : {}),
      },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return;
    const json = (await res.json()) as {
      data?: Array<{ status: string; details?: { error?: string } }>;
    };
    const dead = (json.data ?? [])
      .map((ticket, i) =>
        ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered"
          ? tokens[i]?.id
          : null
      )
      .filter((id): id is string => Boolean(id));
    if (dead.length > 0) {
      await prisma.mobilePushToken.deleteMany({ where: { id: { in: dead } } });
    }
  } catch {
    // Push is best effort; the in-app inbox remains the source of truth.
  }
}
