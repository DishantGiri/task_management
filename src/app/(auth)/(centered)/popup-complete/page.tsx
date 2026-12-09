"use client";

import { useEffect } from "react";
import { LayeredCheckCircle } from "@/components/icons";

export default function PopupCompletePage() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (window.opener && !window.opener.closed) {
      try {
        window.opener.postMessage(
          { type: "lakshya-auth-complete" },
          window.location.origin
        );
      } catch {
        // ignore cross-origin issues
      }
      window.close();
    } else {
      window.location.href = "/dashboard";
    }
  }, []);

  return (
    <div
      data-kubai-trigger
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#EAECF0] bg-white p-8 text-center shadow-card"
    >
      <LayeredCheckCircle size={36} className="h-9 w-9 text-[#16A34A]" />
      <div>
        <p className="text-sm font-semibold text-[#20232B]">
          Signed in successfully
        </p>
        <p className="mt-1 text-xs text-[#737987]">
          Returning you to Taskquay Workspace...
        </p>
      </div>
    </div>
  );
}
