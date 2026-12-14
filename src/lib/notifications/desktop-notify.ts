"use client";

const DESKTOP_NOTIFY_PREF_KEY = "lakshya-desktop-notify";

export type DesktopPermissionState = NotificationPermission | "unsupported";
export type BrowserSoundState = "running" | "suspended" | "unsupported";

export function getDesktopNotificationPermission(): DesktopPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission;
}

/** Notifications & alert sounds are mandatory and cannot be muted in-app. */
export function isDesktopNotifyEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    if (localStorage.getItem(DESKTOP_NOTIFY_PREF_KEY) === "off") {
      localStorage.setItem(DESKTOP_NOTIFY_PREF_KEY, "on");
    }
  } catch {
    // ignore storage errors
  }
  return true;
}

export function setDesktopNotifyEnabled(_enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DESKTOP_NOTIFY_PREF_KEY, "on");
    window.dispatchEvent(
      new CustomEvent("lakshya:desktop-notify-changed", {
        detail: { enabled: true },
      })
    );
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

let cachedNotificationAudio: HTMLAudioElement | null = null;
const NOTIF_SOUND_URL = "/notification.mp3";
let notifBuffer: AudioBuffer | null = null;
let notifBytes: Promise<ArrayBuffer | null> | null = null;

function fetchNotifBytes(): Promise<ArrayBuffer | null> {
  if (!notifBytes) {
    notifBytes = fetch(NOTIF_SOUND_URL, { cache: "force-cache" })
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  }
  return notifBytes;
}

async function ensureNotifBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (notifBuffer) return notifBuffer;
  const bytes = await fetchNotifBytes();
  if (!bytes) return null;
  try {
    notifBuffer = await ctx.decodeAudioData(bytes.slice(0));
  } catch {
    notifBuffer = null;
  }
  return notifBuffer;
}

function playFallbackNotificationAudio(volume = 0.75): void {
  try {
    if (!cachedNotificationAudio) {
      cachedNotificationAudio = new Audio(NOTIF_SOUND_URL);
      cachedNotificationAudio.preload = "auto";
    }
    cachedNotificationAudio.volume = volume;
    cachedNotificationAudio.currentTime = 0;
    void cachedNotificationAudio.play().catch(() => {
      // ignore browser autoplay restriction before first user gesture
    });
  } catch {
    // ignore audio errors
  }
}

/**
 * Plays /notification.mp3 when a new notification arrives (always active).
 */
export function playNotificationChime(volume = 0.75): void {
  if (typeof window === "undefined") return;
  if (pokeCtx && pokeCtx.state === "running") {
    void ensureNotifBuffer(pokeCtx).then((buffer) => {
      if (!buffer || !pokeCtx || pokeCtx.state !== "running") {
        playFallbackNotificationAudio(volume);
        return;
      }
      try {
        const src = pokeCtx.createBufferSource();
        const gain = pokeCtx.createGain();
        gain.gain.value = volume;
        src.buffer = buffer;
        src.connect(gain).connect(pokeCtx.destination);
        src.start(0);
      } catch {
        playFallbackNotificationAudio(volume);
      }
    });
    return;
  }
  playFallbackNotificationAudio(volume);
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
      icon: "/brand-logo.png",
      badge: "/favicon.png",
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

/* ---------------------------------------------------------------------------
 * Poke sound (public/poke.wav) via Web Audio.
 * A sound started by a realtime event (not a click) is often blocked by
 * autoplay rules for <audio>. An AudioContext unlocked once by a user gesture
 * can play decoded buffers later without further checks.
 * ------------------------------------------------------------------------- */

const POKE_SOUND_URL = "/vibration_msg.mp3";
let pokeCtx: AudioContext | null = null;
let pokeBuffer: AudioBuffer | null = null;
let pokeBytes: Promise<ArrayBuffer | null> | null = null;
let pokeSource: AudioBufferSourceNode | null = null;
let pokeAudioEl: HTMLAudioElement | null = null;

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function fetchPokeBytes(): Promise<ArrayBuffer | null> {
  if (!pokeBytes) {
    pokeBytes = fetch(POKE_SOUND_URL, { cache: "force-cache" })
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  }
  return pokeBytes;
}

async function ensurePokeBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (pokeBuffer) return pokeBuffer;
  const bytes = await fetchPokeBytes();
  if (!bytes) return null;
  try {
    // decodeAudioData detaches the buffer, so decode a copy.
    pokeBuffer = await ctx.decodeAudioData(bytes.slice(0));
  } catch {
    pokeBuffer = null;
  }
  return pokeBuffer;
}

function unlockPokeAudio() {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return;
  if (!pokeCtx) pokeCtx = new Ctor();
  const notifyIfRunning = () => {
    if (pokeCtx?.state === "running") {
      window.dispatchEvent(new CustomEvent("meridian:sound-state-changed"));
    }
  };
  if (pokeCtx.state === "suspended") {
    void pokeCtx
      .resume()
      .then(notifyIfRunning)
      .catch(() => {});
  } else {
    notifyIfRunning();
  }
  // Play one silent frame: required by Safari to fully unlock output.
  try {
    const silent = pokeCtx.createBuffer(1, 1, 22050);
    const src = pokeCtx.createBufferSource();
    src.buffer = silent;
    src.connect(pokeCtx.destination);
    src.start(0);
  } catch {
    // ignore
  }
  void ensurePokeBuffer(pokeCtx);
  void ensureNotifBuffer(pokeCtx);
}

export function getBrowserSoundState(): BrowserSoundState {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return "unsupported";
  if (pokeCtx && pokeCtx.state === "running") return "running";
  return "suspended";
}

export async function probeBrowserSound(): Promise<BrowserSoundState> {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return "unsupported";
  try {
    if (!pokeCtx) pokeCtx = new Ctor();
    if (pokeCtx.state !== "running") {
      await pokeCtx.resume().catch(() => {});
    }
    if (pokeCtx.state === "running") {
      void ensurePokeBuffer(pokeCtx);
      void ensureNotifBuffer(pokeCtx);
      return "running";
    }
  } catch {
    // ignore
  }
  return "suspended";
}

export async function unlockBrowserSound(
  playConfirmation = false
): Promise<BrowserSoundState> {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return "unsupported";
  try {
    if (!pokeCtx) pokeCtx = new Ctor();
    if (pokeCtx.state !== "running") {
      await pokeCtx.resume().catch(() => {});
    }
    try {
      const silent = pokeCtx.createBuffer(1, 1, 22050);
      const src = pokeCtx.createBufferSource();
      src.buffer = silent;
      src.connect(pokeCtx.destination);
      src.start(0);
    } catch {
      // ignore
    }
    if (pokeCtx.state === "running") {
      void ensurePokeBuffer(pokeCtx);
      await ensureNotifBuffer(pokeCtx);
      if (playConfirmation) {
        playNotificationChime(0.6);
      }
      window.dispatchEvent(new CustomEvent("meridian:sound-state-changed"));
      return "running";
    }
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent("meridian:sound-state-changed"));
  return "suspended";
}

/**
 * Preload the poke sound and unlock audio on every user gesture until it
 * succeeds (cheap no-op afterwards). Call once when the app mounts.
 */
export function preparePokeSound(): () => void {
  if (typeof window === "undefined") return () => {};
  void fetchPokeBytes();
  const onGesture = () => unlockPokeAudio();
  const opts = { capture: true, passive: true } as const;
  window.addEventListener("pointerdown", onGesture, opts);
  window.addEventListener("keydown", onGesture, opts);
  window.addEventListener("touchstart", onGesture, opts);
  if (process.env.NODE_ENV !== "production") {
    (window as unknown as { __lakshyaPokeSound?: () => Promise<string> }).__lakshyaPokeSound =
      async () => {
        await playPokeSound();
        return pokeCtx ? `context:${pokeCtx.state}, buffer:${Boolean(pokeBuffer)}` : "no context";
      };
    (window as unknown as { __lakshyaStopPokeSound?: () => string }).__lakshyaStopPokeSound =
      () => {
        const wasPlaying = Boolean(pokeSource);
        stopPokeSound();
        return wasPlaying ? "stopped" : "nothing playing";
      };
  }
  return () => {
    window.removeEventListener("pointerdown", onGesture, opts);
    window.removeEventListener("keydown", onGesture, opts);
    window.removeEventListener("touchstart", onGesture, opts);
  };
}

function playFallbackBuzz() {
  try {
    if (!pokeAudioEl) {
      pokeAudioEl = new Audio(POKE_SOUND_URL);
      pokeAudioEl.preload = "auto";
    }
    pokeAudioEl.pause();
    pokeAudioEl.currentTime = 0;
    pokeAudioEl.loop = true;
    pokeAudioEl.volume = 0.9;
    void pokeAudioEl.play().catch(() => {});
  } catch {
    // ignore
  }
}

/** Play public/vibration_msg.mp3. Stops any buzz sound that's still playing. */
export async function playPokeSound(): Promise<void> {
  if (typeof window === "undefined") return;
  const Ctor = getAudioContextCtor();
  if (!Ctor) {
    playFallbackBuzz();
    return;
  }
  try {
    if (!pokeCtx) pokeCtx = new Ctor();
    if (pokeCtx.state !== "running") {
      await pokeCtx.resume().catch(() => {});
    }
    const buffer = await ensurePokeBuffer(pokeCtx);
    if (!buffer || pokeCtx.state !== "running") {
      playFallbackBuzz();
      return;
    }
    try {
      pokeSource?.stop();
    } catch {
      // already stopped
    }
    if (pokeAudioEl) {
      pokeAudioEl.pause();
      pokeAudioEl.currentTime = 0;
    }
    const src = pokeCtx.createBufferSource();
    const gain = pokeCtx.createGain();
    gain.gain.value = 0.9;
    src.buffer = buffer;
    src.loop = true;
    src.connect(gain).connect(pokeCtx.destination);
    src.start(0);
    pokeSource = src;
  } catch (err) {
    console.warn("[buzz] Could not play sound", err);
    playFallbackBuzz();
  }
}

/** Stop the buzz sound right away (with a short fade so it doesn't click). */
export function stopPokeSound(): void {
  if (pokeAudioEl) {
    try {
      pokeAudioEl.pause();
      pokeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
  }
  const src = pokeSource;
  if (!src || !pokeCtx) return;
  pokeSource = null;
  try {
    const fade = pokeCtx.createGain();
    // Re-route through a quick fade-out, then stop.
    src.disconnect();
    src.connect(fade).connect(pokeCtx.destination);
    const now = pokeCtx.currentTime;
    fade.gain.setValueAtTime(0.9, now);
    fade.gain.linearRampToValueAtTime(0, now + 0.12);
    src.stop(now + 0.13);
  } catch {
    try {
      src.stop();
    } catch {
      // already stopped
    }
  }
}

/** Shared gesture-unlocked AudioContext for call tones and chimes. */
export async function getSharedAudioContext(): Promise<AudioContext | null> {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  if (!pokeCtx) pokeCtx = new Ctor();
  if (pokeCtx.state !== "running") {
    await pokeCtx.resume().catch(() => {});
  }
  return pokeCtx.state === "running" ? pokeCtx : null;
}

/** Meeting reminder chime: always plays. */
export function playReminderSound(): void {
  playNotificationChime(0.9);
}

/** Meeting reminders get a richer toast from the chat provider instead. */
export function isMeetingReminderNotification(n: { type: string; title: string }): boolean {
  return n.type === "MEETING" && n.title.startsWith("📅");
}
