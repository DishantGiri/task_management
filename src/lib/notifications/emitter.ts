import { EventEmitter } from "node:events";

export interface LiveNotificationPayload {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

const globalForEmitter = globalThis as unknown as {
  __lakshyaNotifEmitter?: EventEmitter;
};

function getEmitter(): EventEmitter {
  if (!globalForEmitter.__lakshyaNotifEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    globalForEmitter.__lakshyaNotifEmitter = emitter;
  }
  return globalForEmitter.__lakshyaNotifEmitter;
}

export function emitLiveNotification(payload: LiveNotificationPayload): void {
  getEmitter().emit(`user:${payload.userId}`, payload);
}

export function subscribeUserNotifications(
  userId: string,
  handler: (payload: LiveNotificationPayload) => void
): () => void {
  const emitter = getEmitter();
  const channel = `user:${userId}`;
  emitter.on(channel, handler);
  return () => {
    emitter.off(channel, handler);
  };
}

/* ---------------------------------------------------------------------------
 * Chat realtime channel (per-user fan-out, same in-process emitter)
 * ------------------------------------------------------------------------- */

export function emitChatEvent(userIds: string[], payload: unknown): void {
  const emitter = getEmitter();
  for (const userId of new Set(userIds)) {
    emitter.emit(`chat:${userId}`, payload);
  }
}

export function subscribeUserChat(
  userId: string,
  handler: (payload: unknown) => void
): () => void {
  const emitter = getEmitter();
  const channel = `chat:${userId}`;
  emitter.on(channel, handler);
  return () => {
    emitter.off(channel, handler);
  };
}

/* Presence: counts open chat streams per user (per server process). */
const globalForPresence = globalThis as unknown as {
  __lakshyaChatPresence?: Map<string, number>;
};

function presenceMap(): Map<string, number> {
  if (!globalForPresence.__lakshyaChatPresence) {
    globalForPresence.__lakshyaChatPresence = new Map();
  }
  return globalForPresence.__lakshyaChatPresence;
}

export function markChatOnline(userId: string): void {
  const map = presenceMap();
  map.set(userId, (map.get(userId) ?? 0) + 1);
}

export function markChatOffline(userId: string): void {
  const map = presenceMap();
  const next = (map.get(userId) ?? 1) - 1;
  if (next <= 0) map.delete(userId);
  else map.set(userId, next);
}

export function getChatOnlineUserIds(): string[] {
  return Array.from(presenceMap().keys());
}
