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
