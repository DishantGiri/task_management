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
