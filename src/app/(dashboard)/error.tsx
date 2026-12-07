"use client";

import { useEffect } from "react";
import { LayeredAlertTriangle, RefreshCw } from "@/components/icons";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard error:", error);
  }, [error]);

  return (
    <div
      data-kubai-trigger
      className="flex min-h-[420px] flex-col items-center justify-center rounded-lg border border-[#EAECF0] bg-white p-8 text-center shadow-subtle"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-[#EF4444] mb-3">
        <LayeredAlertTriangle size={28} className="h-7 w-7" />
      </div>
      <h2 className="text-base font-semibold text-[#20232B]">
        Something went wrong
      </h2>
      <p className="mt-1 max-w-md text-xs text-[#737987]">
        We ran into an unexpected error loading this view. Please try again.
      </p>
      {error?.message && (
        <p className="mt-2 max-w-lg rounded-md border border-[#EAECF0] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#16181E] px-3 py-1.5 font-mono text-[11px] text-[#525866] dark:text-[#A8B0BE] break-words">
          {error.message}
        </p>
      )}
      <Button size="sm" className="mt-4" onClick={reset}>
        <RefreshCw className="h-3.5 w-3.5" />
        Retry
      </Button>
    </div>
  );
}
