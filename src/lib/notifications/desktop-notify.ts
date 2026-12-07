"use client";

const DESKTOP_NOTIFY_PREF_KEY = "lakshya-desktop-notify";

export type DesktopPermissionState = NotificationPermission | "unsupported";

export function getDesktopNotificationPermission(): DesktopPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission;
}

export function isDesktopNotifyEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(DESKTOP_NOTIFY_PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setDesktopNotifyEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DESKTOP_NOTIFY_PREF_KEY, enabled ? "on" : "off");
  } catch {
    // ignore storage errors
  }
}

export async function requestDesktopNotificationPermission(): Promise<DesktopPermissionState> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  try {
    const result = await window.Notification.requestPermission();
    if (result === "granted") {
      setDesktopNotifyEnabled(true);
    }
    return result;
  } catch {
    return window.Notification.permission;
  }
}

/**
 * Plays a gentle, modern two-tone notification chime via Web Audio API.
 * Silently no-ops if AudioContext is unavailable or blocked before user gesture.
 */
export function playNotificationChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.06, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(880, now, 0.14); // A5
    playTone(1174.66, now + 0.09, 0.22); // D6

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    // ignore audio restrictions
  }
}

/**
 * Fires a native OS desktop popout notification that appears even when the
 * browser window is minimized or in another workspace/tab.
 */
export function showDesktopPopoutNotification(params: {
  id: string;
  title: string;
  body: string;
  onClick?: () => void;
}): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  if (window.Notification.permission !== "granted") {
    return false;
  }
  if (!isDesktopNotifyEnabled()) {
    return false;
  }

  try {
    const notif = new window.Notification(params.title, {
      body: params.body,
      icon: "/logo-icon.png",
      badge: "/logo-icon.png",
      tag: `lakshya-${params.id}`,
      silent: false,
    });

    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      params.onClick?.();
      notif.close();
    };

    return true;
  } catch {
    return false;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Registers /sw.js and subscribes the browser to Web Push (VAPID) so OS popouts
 * arrive even when the browser tab is completely closed.
 */
export async function registerWebPushSubscription(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return false;
  }

  try {
    const keyRes = await fetch("/api/notifications/push-subscription", {
      cache: "no-store",
    });
    if (!keyRes.ok) return false;
    const { supported, publicKey } = (await keyRes.json()) as {
      supported?: boolean;
      publicKey?: string;
    };
    if (!supported || !publicKey) return false;

    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const subJson = sub.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return false;
    }

    const saveRes = await fetch("/api/notifications/push-subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: subJson.endpoint,
        keys: {
          p256dh: subJson.keys.p256dh,
          auth: subJson.keys.auth,
        },
      }),
    });
    return saveRes.ok;
  } catch {
    return false;
  }
}

export async function unregisterWebPushSubscription(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/notifications/push-subscription", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
  } catch {
    // ignore
  }
}
