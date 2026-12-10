"use client";

import { useEffect, useState } from "react";
import { LayeredCheckCircle } from "@/components/icons";
import { Button } from "@/components/ui/button";

const AUTH_COMPLETE_MESSAGE = "lakshya-auth-complete";
const AUTH_CHANNEL_NAME = "taskquay-auth";
const AUTH_STORAGE_KEY = "taskquay-auth-complete";

export default function PopupCompletePage() {
  const [canCloseManually, setCanCloseManually] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isAuthPopup = Boolean(
      (window.opener && !window.opener.closed) ||
        window.name === "lakshya-google-auth"
    );

    // Notify main tab over all same-origin channels so login completes even
    // if Google OAuth's Cross-Origin-Opener-Policy severed window.opener.
    if (window.opener && !window.opener.closed) {
      try {
        window.opener.postMessage(
          { type: AUTH_COMPLETE_MESSAGE },
          window.location.origin
        );
      } catch {
        // ignore cross-origin issues
      }
    }

    try {
      if (typeof BroadcastChannel !== "undefined") {
        const bc = new BroadcastChannel(AUTH_CHANNEL_NAME);
        bc.postMessage({ type: AUTH_COMPLETE_MESSAGE });
        bc.close();
      }
    } catch {
      // ignore BroadcastChannel errors
    }

    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }

    if (isAuthPopup) {
      window.close();
      const retryTimer = window.setTimeout(() => {
        window.close();
      }, 150);
      const fallbackTimer = window.setTimeout(() => {
        setCanCloseManually(true);
      }, 400);

      return () => {
        window.clearTimeout(retryTimer);
        window.clearTimeout(fallbackTimer);
      };
    }

    window.location.href = "/dashboard";
  }, []);

  return (
    <div
      data-kubai-trigger
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#EAECF0] bg-white p-8 text-center shadow-card dark:border-white/[0.08] dark:bg-[#13151A]"
    >
      <LayeredCheckCircle size={36} className="h-9 w-9 text-[#16A34A]" />
      <div>
        <p className="text-sm font-semibold text-[#20232B] dark:text-[#F4F6FA]">
          Signed in successfully
        </p>
        <p className="mt-1 text-xs text-[#737987] dark:text-[#9CA3AF]">
          {canCloseManually
            ? "You can close this window and return to Taskquay."
            : "Returning you to Taskquay Workspace..."}
        </p>
      </div>
      {canCloseManually && (
        <Button
          type="button"
          size="sm"
          onClick={() => window.close()}
          className="mt-1"
        >
          Close window
        </Button>
      )}
    </div>
  );
}
