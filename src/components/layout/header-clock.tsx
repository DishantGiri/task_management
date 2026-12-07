"use client";

import { useEffect, useState } from "react";
import { Clock, Globe } from "lucide-react";
import { getServerNow } from "@/lib/utils/server-clock";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const HOUR_FORMAT_KEY = "meridian-clock-24h";

function getLongTimeZone(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "long",
    }).formatToParts(date);
    return parts.find((p) => p.type === "timeZoneName")?.value || timeZone;
  } catch {
    return timeZone;
  }
}

export function HeaderClock({
  variant = "header",
}: {
  variant?: "header" | "sidebar";
} = {}) {
  const inSidebar = variant === "sidebar";
  const [now, setNow] = useState<Date | null>(null);
  const [timeZone, setTimeZone] = useState<string>("UTC");
  const [use24Hour, setUse24Hour] = useState<boolean>(false);

  useEffect(() => {
    try {
      const detectedTz =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      setTimeZone(detectedTz);
      const savedFormat = window.localStorage.getItem(HOUR_FORMAT_KEY);
      if (savedFormat === "true") setUse24Hour(true);
    } catch {
      // fallback to UTC / 12h
    }

    setNow(getServerNow());
    const interval = setInterval(() => {
      setNow(getServerNow());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const toggleHourFormat = (next24h: boolean) => {
    setUse24Hour(next24h);
    try {
      window.localStorage.setItem(HOUR_FORMAT_KEY, String(next24h));
    } catch {
      // ignore storage errors
    }
  };

  if (!now) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          "h-8 items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] dark:border-white/[0.08] dark:bg-[#13151A] animate-pulse",
          inSidebar ? "flex h-5 w-32 border-0" : "hidden sm:flex w-[176px]",
        )}
      />
    );
  }

  const compactDate = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(now);

  const fullDate = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(now);

  const liveTime = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: !use24Hour,
  }).format(now);

  const longTz = getLongTimeZone(now, timeZone);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={`${fullDate} · ${liveTime} (${timeZone})`}
          aria-label={`Current time ${liveTime} ${compactDate} in ${timeZone}`}
          className={cn(
            "h-8 items-center gap-2 rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[12px] text-[#20232B] hover:border-[#B55E27]/45 hover:bg-[#FBF2EC]/60 dark:border-white/[0.08] dark:bg-[#13151A] dark:text-[#E5E9F0] dark:hover:border-[#E29763]/45 dark:hover:bg-[#1B1917] transition-colors shrink-0",
            inSidebar
              ? "flex h-7 min-w-0 flex-1 justify-start gap-1.5 border-transparent bg-transparent px-0 text-[11.5px] shadow-none hover:border-transparent hover:bg-transparent dark:border-transparent dark:bg-transparent dark:hover:border-transparent dark:hover:bg-transparent"
              : "dm-well hidden sm:inline-flex",
          )}
        >
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#B55E27]/60 dark:bg-[#E29763]/60 opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#B55E27] dark:bg-[#E29763]" />
          </span>

          <span
            className={cn(
              "font-medium text-[#525866] dark:text-[#A8B0BE]",
              inSidebar ? "inline" : "hidden xl:inline",
            )}
          >
            {compactDate}
          </span>

          <span
            className={cn(
              "h-3 w-px bg-[#DDE1EA] dark:bg-white/[0.12]",
              inSidebar ? "inline" : "hidden xl:inline",
            )}
          />

          <span className="font-mono font-semibold tabular-nums tracking-tight text-[#20232B] dark:text-[#F4F6FA]">
            {liveTime}
          </span>
        </button>
      </PopoverTrigger>

      <PopoverContent
        side={inSidebar ? "right" : "bottom"}
        align="end"
        sideOffset={inSidebar ? 12 : 4}
        className="w-[272px] p-3.5 rounded-2xl border-[#EAECF0] dark:border-white/[0.09] space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9E4F1E] dark:text-[#E29763]">
            <Clock className="h-3.5 w-3.5" />
            Live Local Time
          </div>
          <div className="inline-flex rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#13151A]">
            <button
              type="button"
              onClick={() => toggleHourFormat(false)}
              className={cn(
                "rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition-colors",
                !use24Hour
                  ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                  : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF]",
              )}
            >
              12h
            </button>
            <button
              type="button"
              onClick={() => toggleHourFormat(true)}
              className={cn(
                "rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition-colors",
                use24Hour
                  ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                  : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF]",
              )}
            >
              24h
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA]/80 dark:border-white/[0.07] dark:bg-[#121419] px-3.5 py-3 text-center">
          <p className="font-mono text-2xl font-bold tabular-nums tracking-tight text-[#20232B] dark:text-[#F4F6FA]">
            {liveTime}
          </p>
          <p className="mt-1 text-xs font-medium text-[#525866] dark:text-[#A8B0BE]">
            {fullDate}
          </p>
        </div>

        <div className="flex items-start gap-2 text-[11.5px] text-[#525866] dark:text-[#9CA3AF]">
          <Globe className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#B55E27] dark:text-[#E29763]" />
          <div className="min-w-0">
            <p className="font-medium text-[#20232B] dark:text-[#E5E9F0] truncate">
              {timeZone.replace(/_/g, " ")}
            </p>
            <p className="text-[10.5px] text-[#737987] dark:text-[#8B93A3]">
              {longTz}
            </p>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
