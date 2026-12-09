"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, LogIn, RefreshCw, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { getServerNow } from "@/lib/utils/server-clock";
import { Progress } from "@/components/ui/progress";

interface AttendancePayload {
  found: boolean;
  date: string | null;
  clockInTime: string | null;
  clockOutTime: string | null;
  attendanceStatus: string | null;
  hoursWorked: number;
  isHalfDay: boolean;
  isRemote: boolean;
  employmentType?: "intern" | "fulltime";
  shiftTargetHours?: number;
  shiftCompletedPercent?: number;
  fetchedAt?: number;
}

function formatHrmsTime(timeStr: string | null): string {
  if (!timeStr) return "--/--";
  const parts = timeStr.split(":").map(Number);
  if (parts.length < 2 || parts.some((n) => Number.isNaN(n))) return timeStr;
  const [h24, m] = parts;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function parseClockInDate(
  dateStr: string | null,
  timeStr: string | null
): Date | null {
  if (!timeStr) return null;
  const tParts = timeStr.split(":").map(Number);
  if (tParts.length < 2 || tParts.some((n) => Number.isNaN(n))) return null;
  const [hh, mm, ss = 0] = tParts;

  const now = getServerNow();
  let y = now.getFullYear();
  let m = now.getMonth();
  let d = now.getDate();

  if (dateStr) {
    const dParts = dateStr.split("-").map(Number);
    if (dParts.length === 3 && !dParts.some((n) => Number.isNaN(n))) {
      y = dParts[0];
      m = dParts[1] - 1;
      d = dParts[2];
    }
  }

  const parsed = new Date(y, m, d, hh, mm, ss, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatLiveDuration(totalSeconds: number, showSeconds: boolean): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (showSeconds) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
  }
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

export function HrmsAttendanceCard({ className }: { className?: string }) {
  const [data, setData] = useState<AttendancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadAttendance = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await fetch("/api/hrms/attendance", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as AttendancePayload;
      setData(json);
      setNowMs(getServerNow().getTime());
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAttendance(false);

    const poll = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadAttendance(false);
      }
    }, 30_000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void loadAttendance(false);
      }
    };

    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      clearInterval(poll);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [loadAttendance]);

  const isClockedIn = Boolean(data?.clockInTime && !data?.clockOutTime);
  const isClockedOut = Boolean(data?.clockInTime && data?.clockOutTime);

  // Tick every second while actively clocked in (stops automatically once clocked out)
  useEffect(() => {
    if (!isClockedIn) return;
    setNowMs(getServerNow().getTime());
    const timer = setInterval(() => {
      setNowMs(getServerNow().getTime());
    }, 1000);
    return () => clearInterval(timer);
  }, [isClockedIn]);

  // Compute live elapsed seconds from clockInTime until clockOutTime
  const liveSecondsWorked = (() => {
    if (!data?.clockInTime) return 0;
    if (isClockedOut) {
      return Math.max(0, Math.round((data.hoursWorked ?? 0) * 3600));
    }
    const clockInDate = parseClockInDate(data.date, data.clockInTime);
    if (clockInDate && nowMs >= clockInDate.getTime()) {
      return Math.floor((nowMs - clockInDate.getTime()) / 1000);
    }
    // Fallback if client timezone differs from HRMS clockInTime: use HRMS hoursWorked + elapsed since fetch
    const sinceFetchSec = data.fetchedAt
      ? Math.max(0, Math.floor((Date.now() - data.fetchedAt) / 1000))
      : 0;
    return Math.max(0, Math.round((data.hoursWorked ?? 0) * 3600) + sinceFetchSec);
  })();

  const liveHoursWorked = liveSecondsWorked / 3600;
  const isIntern = data?.employmentType === "intern";
  const shiftTargetHours =
    data?.shiftTargetHours ??
    (isIntern ? (data?.isHalfDay ? 3.5 : 7) : data?.isHalfDay ? 4 : 8);
  const shiftProgress =
    shiftTargetHours > 0
      ? Math.min(100, Math.round((liveHoursWorked / shiftTargetHours) * 100))
      : 0;

  return (
    <div
      className={cn(
        "dm-card rounded-[24px] border border-[#EAECF0] bg-white px-5 py-4 dark:border-white/[0.08] dark:bg-[#13151A]",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="h-4 w-4 shrink-0 text-[#B55E27] dark:text-[#E29763]" />
          <h2 className="text-[13.5px] font-semibold tracking-tight text-[#20232B] dark:text-[#F4F6FA] truncate">
            Today&apos;s Attendance
          </h2>
          {isClockedIn ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Clocked In
            </span>
          ) : isClockedOut ? (
            <span className="inline-flex items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-2 py-0.5 text-[10px] font-semibold text-[#525866] dark:border-white/[0.08] dark:bg-[#191C23] dark:text-[#9CA3AF]">
              Clocked Out
            </span>
          ) : !loading ? (
            <span className="inline-flex items-center rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300">
              Not Clocked In
            </span>
          ) : null}
          {data?.isRemote && (
            <span className="rounded-full border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:border-sky-500/30 dark:bg-sky-950/50 dark:text-sky-300">
              Remote
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => loadAttendance(true)}
          disabled={refreshing}
          title="Refresh HRMS attendance"
          aria-label="Refresh HRMS attendance"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#9CA3AF] hover:bg-[#F7F8FA] hover:text-[#20232B] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F6FA] transition-colors"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
          />
        </button>
      </div>

      {loading ? (
        <div className="mt-3.5 grid grid-cols-2 gap-3 animate-pulse">
          <div className="h-12 rounded-xl bg-[#F3F4F6] dark:bg-white/[0.05]" />
          <div className="h-12 rounded-xl bg-[#F3F4F6] dark:bg-white/[0.05]" />
        </div>
      ) : (
        <>
          <div className="mt-3.5 grid grid-cols-2 gap-3">
            <div className="dm-well rounded-xl border border-[#EAECF0] bg-[#F7F8FA]/80 px-3 py-2.5 dark:border-white/[0.07] dark:bg-[#0F1014]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#737987] dark:text-[#8E95A4]">
                <LogIn className="h-3 w-3 text-[#B55E27] dark:text-[#E29763]" />
                Clock In
              </div>
              <p className="mt-1 text-[17px] font-bold tabular-nums tracking-tight text-[#20232B] dark:text-[#F4F6FA]">
                {formatHrmsTime(data?.clockInTime ?? null)}
              </p>
              {data?.clockOutTime && (
                <p className="text-[10.5px] text-[#737987]">
                  Out: {formatHrmsTime(data.clockOutTime)}
                </p>
              )}
            </div>

            <div className="dm-well rounded-xl border border-[#EAECF0] bg-[#F7F8FA]/80 px-3 py-2.5 dark:border-white/[0.07] dark:bg-[#0F1014]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#737987] dark:text-[#8E95A4]">
                <Timer className="h-3 w-3 text-[#B55E27] dark:text-[#E29763]" />
                Hours Worked
              </div>
              <p className="mt-1 font-mono text-[16px] font-bold tabular-nums tracking-tight text-[#B55E27] dark:text-[#E29763]">
                {data?.clockInTime
                  ? formatLiveDuration(liveSecondsWorked, isClockedIn)
                  : "--/--"}
              </p>
              <p className="text-[10.5px] tabular-nums text-[#737987]">
                {data?.clockInTime
                  ? `${shiftProgress}% of ${shiftTargetHours}h${
                      isIntern ? " intern" : ""
                    } shift`
                  : `Waiting for clock-in (${shiftTargetHours}h shift)`}
              </p>
            </div>
          </div>

          {data?.clockInTime && (
            <div className="mt-3">
              <Progress value={shiftProgress} className="h-1.5" />
            </div>
          )}
        </>
      )}
    </div>
  );
}
