"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BellOff,
  BellRing,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import {
  type BrowserSoundState,
  type DesktopPermissionState,
  getBrowserSoundState,
  getDesktopNotificationPermission,
  probeBrowserSound,
  registerWebPushSubscription,
  requestDesktopNotificationPermission,
  setDesktopNotifyEnabled,
  unlockBrowserSound,
} from "@/lib/notifications/desktop-notify";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";

export function NotificationGate() {
  const isAuthPopup =
    typeof window !== "undefined" && window.name === "lakshya-google-auth";
  const [checked, setChecked] = useState(false);
  const [permission, setPermission] =
    useState<DesktopPermissionState>("default");
  const [soundState, setSoundState] =
    useState<BrowserSoundState>("running");
  const [requestingNotif, setRequestingNotif] = useState(false);
  const [requestingSound, setRequestingSound] = useState(false);

  useEffect(() => {
    if (!isAuthPopup) return;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const bc = new BroadcastChannel("taskquay-auth");
        bc.postMessage({ type: "lakshya-auth-complete" });
        bc.close();
      }
    } catch {
      // ignore
    }
    try {
      window.localStorage.setItem("taskquay-auth-complete", String(Date.now()));
    } catch {
      // ignore
    }
    window.close();
  }, [isAuthPopup]);

  const syncState = useCallback(async () => {
    setDesktopNotifyEnabled(true);
    const perm = getDesktopNotificationPermission();
    setPermission(perm);

    const probed = await probeBrowserSound();
    setSoundState(probed);
    setChecked(true);
  }, []);

  useEffect(() => {
    void syncState();

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void syncState();
      }
    };

    const onPrefChanged = () => {
      void syncState();
    };

    const onSoundChanged = () => {
      setSoundState(getBrowserSoundState());
    };

    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    window.addEventListener("storage", onPrefChanged);
    window.addEventListener("meridian:notifications-pref-changed", onPrefChanged);
    window.addEventListener("meridian:sound-state-changed", onSoundChanged);

    let permStatus: PermissionStatus | null = null;
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "notifications" as PermissionName })
        .then((status) => {
          permStatus = status;
          status.onchange = () => void syncState();
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      window.removeEventListener("storage", onPrefChanged);
      window.removeEventListener(
        "meridian:notifications-pref-changed",
        onPrefChanged
      );
      window.removeEventListener("meridian:sound-state-changed", onSoundChanged);
      if (permStatus) permStatus.onchange = null;
    };
  }, [syncState]);

  const handleTurnOnToggle = async (nextChecked: boolean) => {
    if (!nextChecked || requestingNotif) return;
    setRequestingNotif(true);
    try {
      let perm = getDesktopNotificationPermission();
      if (perm === "default") {
        perm = await requestDesktopNotificationPermission();
      }
      setPermission(perm);

      if (perm === "denied") {
        toast.error(
          "Notifications are blocked by your browser. Click the site settings icon in your address bar and allow Notifications."
        );
        return;
      }

      if (perm === "granted") {
        setDesktopNotifyEnabled(true);
        await registerWebPushSubscription();
        window.dispatchEvent(new CustomEvent("meridian:notifications-pref-changed"));
        toast.success("Popup notifications enabled");
      }
    } finally {
      setRequestingNotif(false);
    }
  };

  const handleTurnOnSound = async (nextChecked: boolean) => {
    if (!nextChecked || requestingSound) return;
    setRequestingSound(true);
    try {
      const next = await unlockBrowserSound(true);
      setSoundState(next);
      if (next === "running") {
        toast.success("Browser alert sound enabled");
      } else {
        toast.error(
          "Sound is blocked by your browser. Click the site settings icon in your address bar and set Sound → Allow."
        );
      }
    } finally {
      setRequestingSound(false);
    }
  };

  if (isAuthPopup || !checked) return null;

  const needsNotif = permission !== "unsupported" && permission !== "granted";
  const needsSound = soundState === "suspended";
  const isLocked = needsNotif || needsSound;
  if (!isLocked) return null;

  const isBrowserBlocked = permission === "denied";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-gate-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
    >
      <div className="dm-card w-full max-w-md rounded-[24px] border border-[#EAECF0] bg-white p-6 shadow-2xl dark:border-white/[0.1] dark:bg-[#13151A] space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#F2D8C4] bg-[#FBF2EC] text-[#B55E27] dark:border-[#E29763]/35 dark:bg-[#2A1E17] dark:text-[#E29763]">
            {isBrowserBlocked ? (
              <ShieldAlert className="h-5 w-5 text-red-500" />
            ) : needsNotif ? (
              <BellOff className="h-5 w-5" />
            ) : (
              <VolumeX className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <h2
              id="notif-gate-title"
              className="text-[17px] font-semibold tracking-tight text-[#20232B] dark:text-[#F4F6FA]"
            >
              Enable Notifications &amp; Browser Sound
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#525866] dark:text-[#A8B0BE]">
              Popup notifications and browser alert sounds are required for task
              assignments, Mayday alerts, Buzzes, and meeting reminders, and
              cannot be turned off.
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {/* Row 1: Popup Notifications */}
          {permission !== "unsupported" && (
            <div className="dm-well flex items-center justify-between gap-4 rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#0E1015] px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <BellRing className="h-4 w-4 shrink-0 text-[#B55E27] dark:text-[#E29763]" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                    Popup Notifications
                  </p>
                  <p className="text-[11px] text-[#737987] dark:text-[#8E95A4]">
                    {permission === "granted"
                      ? "Active"
                      : requestingNotif
                      ? "Waiting for browser permission..."
                      : isBrowserBlocked
                      ? "Blocked in browser site settings"
                      : "Toggle on to allow desktop alerts"}
                  </p>
                </div>
              </div>
              {permission === "granted" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Active
                </span>
              ) : (
                <Switch
                  checked={false}
                  disabled={requestingNotif || isBrowserBlocked}
                  onCheckedChange={handleTurnOnToggle}
                  aria-label="Turn on popup notifications"
                />
              )}
            </div>
          )}

          {/* Row 2: Browser Sound */}
          {soundState !== "unsupported" && (
            <div className="dm-well flex items-center justify-between gap-4 rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#0E1015] px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Volume2 className="h-4 w-4 shrink-0 text-[#B55E27] dark:text-[#E29763]" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                    Browser Sound
                  </p>
                  <p className="text-[11px] text-[#737987] dark:text-[#8E95A4]">
                    {soundState === "running"
                      ? "Active — alert chimes unlocked"
                      : requestingSound
                      ? "Unlocking browser audio..."
                      : "Toggle on to enable alert sounds"}
                  </p>
                </div>
              </div>
              {soundState === "running" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Active
                </span>
              ) : (
                <Switch
                  checked={false}
                  disabled={requestingSound}
                  onCheckedChange={handleTurnOnSound}
                  aria-label="Turn on browser sound"
                />
              )}
            </div>
          )}
        </div>

        {isBrowserBlocked && (
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 dark:border-amber-500/30 dark:bg-amber-950/35 px-3.5 py-3 space-y-2.5">
            <p className="text-[11.5px] leading-relaxed text-amber-900 dark:text-amber-200">
              Your browser has blocked notifications for this site. Click the{" "}
              <strong>site settings / lock icon</strong> in your browser address
              bar, set <strong>Notifications → Allow</strong> (and ensure{" "}
              <strong>Sound → Allow</strong>), then click Recheck below.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void syncState()}
              className="h-8 gap-1.5 text-xs w-full"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              I&apos;ve Allowed Notifications &amp; Sound — Recheck
            </Button>
          </div>
        )}

        <p className="text-center text-[11px] text-[#737987] dark:text-[#8E95A4]">
          Keep both Notifications and Sound set to Allow in your browser site
          settings.
        </p>
      </div>
    </div>
  );
}
