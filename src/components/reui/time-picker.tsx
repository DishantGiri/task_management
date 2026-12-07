"use client";

import * as React from "react";
import { Clock } from "@/components/icons";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export interface TimePickerTime {
  hour: number; // 0..23
  minute: number; // 0..59
}

interface TimePickerContextValue {
  id: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  time: TimePickerTime | null;
  minuteStep: number;
  disabled: boolean;
  commit: (next: TimePickerTime | null) => void;
  formatDisplay: (t: TimePickerTime) => string;
}

const TimePickerContext = React.createContext<TimePickerContextValue | null>(
  null
);

function useTimePickerContext(component: string) {
  const ctx = React.useContext(TimePickerContext);
  if (!ctx) {
    throw new Error(`${component} must be used within <TimePicker>`);
  }
  return ctx;
}

/** Parses "HH:mm" (24h) string into TimePickerTime. */
function parseIsoTime(val: string | null | undefined): TimePickerTime | null {
  if (!val) return null;
  const m = val.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

/** Formats TimePickerTime to "HH:mm" (24h) string. */
function toIsoTime(t: TimePickerTime): string {
  return `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`;
}

/** Formats TimePickerTime for 12-hour display (e.g. "02:30 PM"). */
function format12Hour(t: TimePickerTime): string {
  const period = t.hour < 12 ? "AM" : "PM";
  const h12 = t.hour % 12 || 12;
  return `${String(h12).padStart(2, "0")}:${String(t.minute).padStart(2, "0")} ${period}`;
}

/**
 * Parses flexible typed inputs:
 * - "930" -> 09:30
 * - "1430" or "14:30" -> 14:30
 * - "2:30 pm" / "2:30pm" / "230p" -> 14:30
 * - "9 am" / "9a" -> 09:00
 */
function parseFlexibleTimeInput(
  raw: string,
  defaultPeriod: "am" | "pm" = "am"
): TimePickerTime | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;

  const periodMatch = s.match(/(a\.?m\.?|p\.?m\.?|[ap])$/);
  let explicitPeriod: "am" | "pm" | null = null;
  let core = s;
  if (periodMatch) {
    explicitPeriod = periodMatch[1].startsWith("p") ? "pm" : "am";
    core = s.slice(0, -periodMatch[0].length).trim();
  }

  let hour = 0;
  let minute = 0;

  if (core.includes(":")) {
    const parts = core.split(":");
    if (parts.length !== 2) return null;
    hour = Number(parts[0]);
    minute = Number(parts[1]);
  } else if (/^\d{1,4}$/.test(core)) {
    if (core.length <= 2) {
      hour = Number(core);
      minute = 0;
    } else if (core.length === 3) {
      hour = Number(core.slice(0, 1));
      minute = Number(core.slice(1));
    } else {
      hour = Number(core.slice(0, 2));
      minute = Number(core.slice(2));
    }
  } else {
    return null;
  }

  if (Number.isNaN(hour) || Number.isNaN(minute) || minute < 0 || minute > 59) {
    return null;
  }

  if (explicitPeriod) {
    if (hour < 1 || hour > 12) return null;
    if (explicitPeriod === "am") {
      hour = hour === 12 ? 0 : hour;
    } else {
      hour = hour === 12 ? 12 : hour + 12;
    }
  } else {
    if (hour < 0 || hour > 23) return null;
    // Ambiguous 1..12 without am/pm uses defaultPeriod when appropriate
    if (hour >= 1 && hour <= 11 && defaultPeriod === "pm" && core.length <= 3) {
      // Keep 24h interpretation for explicit 0-prefixed or >=13
      if (!core.startsWith("0")) {
        hour = hour + 12;
      }
    }
  }

  return { hour, minute };
}

function snapToMinuteStep(t: TimePickerTime, step: number): TimePickerTime {
  if (step <= 1) return t;
  const totalMinutes = t.hour * 60 + t.minute;
  const snapped = Math.round(totalMinutes / step) * step;
  const wrapped = ((snapped % 1440) + 1440) % 1440;
  return { hour: Math.floor(wrapped / 60), minute: wrapped % 60 };
}

export interface TimePickerProps {
  id?: string;
  value?: string | null; // "HH:mm"
  onValueChange?: (value: string | null) => void;
  minuteStep?: number;
  disabled?: boolean;
  children: React.ReactNode;
}

export function TimePicker({
  id,
  value,
  onValueChange,
  minuteStep = 5,
  disabled = false,
  children,
}: TimePickerProps) {
  const autoId = React.useId();
  const resolvedId = id || autoId;
  const [open, setOpen] = React.useState(false);

  const time = React.useMemo(() => parseIsoTime(value), [value]);

  const commit = React.useCallback(
    (next: TimePickerTime | null) => {
      onValueChange?.(next ? toIsoTime(next) : null);
    },
    [onValueChange]
  );

  const ctx = React.useMemo<TimePickerContextValue>(
    () => ({
      id: resolvedId,
      open,
      setOpen,
      time,
      minuteStep,
      disabled,
      commit,
      formatDisplay: format12Hour,
    }),
    [resolvedId, open, time, minuteStep, disabled, commit]
  );

  return (
    <TimePickerContext.Provider value={ctx}>
      <Popover open={open} onOpenChange={(next) => !disabled && setOpen(next)}>
        {children}
      </Popover>
    </TimePickerContext.Provider>
  );
}

export interface TimePickerInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "value" | "defaultValue" | "onChange"
  > {
  className?: string;
}

export function TimePickerInput({
  className,
  placeholder = "--:-- --",
  onBlur,
  onKeyDown,
  ...props
}: TimePickerInputProps) {
  const ctx = useTimePickerContext("TimePickerInput");
  const [draft, setDraft] = React.useState<string | null>(null);

  const shown = draft ?? (ctx.time ? ctx.formatDisplay(ctx.time) : "");

  const commitDraft = () => {
    if (draft === null) return;
    const raw = draft;
    setDraft(null);
    if (!raw.trim()) {
      ctx.commit(null);
      return;
    }
    const defaultPeriod = ctx.time && ctx.time.hour >= 12 ? "pm" : "am";
    const parsed = parseFlexibleTimeInput(raw, defaultPeriod);
    if (!parsed) return;
    ctx.commit(snapToMinuteStep(parsed, ctx.minuteStep));
  };

  const stepBy = (deltaMinutes: number) => {
    const base = ctx.time ?? { hour: 9, minute: 0 };
    const total = base.hour * 60 + base.minute + deltaMinutes;
    const wrapped = ((total % 1440) + 1440) % 1440;
    ctx.commit({ hour: Math.floor(wrapped / 60), minute: wrapped % 60 });
  };

  return (
    <div
      className={cn(
        "dm-well relative flex h-9 w-full items-center rounded-full border border-[#E2E6EE] bg-white transition-colors focus-within:border-[#B55E27] dark:focus-within:border-[#E29763]/60 focus-within:ring-2 focus-within:ring-[#B55E27]/15 dark:focus-within:ring-[#E29763]/20",
        ctx.disabled && "opacity-60 cursor-not-allowed bg-[#F7F8FA]",
        className
      )}
    >
      <input
        id={ctx.id}
        type="text"
        value={shown}
        placeholder={placeholder}
        disabled={ctx.disabled}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => {
          commitDraft();
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitDraft();
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setDraft(null);
            stepBy(ctx.minuteStep);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (e.altKey) {
              ctx.setOpen(true);
            } else {
              setDraft(null);
              stepBy(-ctx.minuteStep);
            }
          }
          onKeyDown?.(e);
        }}
        className="h-full w-full bg-transparent pl-3.5 pr-9 text-xs tabular-nums text-[#20232B] placeholder:text-[#9CA3AF] focus:outline-none"
        {...props}
      />
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={ctx.disabled}
          aria-label="Open time picker"
          className="absolute right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-[#737987] hover:bg-[#F3F4F6] dark:hover:bg-white/[0.08] hover:text-[#20232B] transition-colors"
        >
          <Clock className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
    </div>
  );
}

export function TimePickerContent({
  align = "end",
  className,
}: {
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const ctx = useTimePickerContext("TimePickerContent");

  const hours12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const minutes = React.useMemo(() => {
    const arr: number[] = [];
    for (let m = 0; m < 60; m += Math.max(1, ctx.minuteStep)) {
      arr.push(m);
    }
    return arr;
  }, [ctx.minuteStep]);

  const currentHour24 = ctx.time?.hour ?? 9;
  const currentHour12 = currentHour24 % 12 || 12;
  const currentMinute = ctx.time?.minute ?? 0;
  const currentPeriod: "am" | "pm" = currentHour24 < 12 ? "am" : "pm";

  const selectHour12 = (h12: number) => {
    const h24 =
      currentPeriod === "am"
        ? h12 === 12
          ? 0
          : h12
        : h12 === 12
        ? 12
        : h12 + 12;
    ctx.commit({ hour: h24, minute: currentMinute });
  };

  const selectMinute = (m: number) => {
    ctx.commit({ hour: currentHour24, minute: m });
  };

  const selectPeriod = (p: "am" | "pm") => {
    const h24 =
      p === "am"
        ? currentHour12 === 12
          ? 0
          : currentHour12
        : currentHour12 === 12
        ? 12
        : currentHour12 + 12;
    ctx.commit({ hour: h24, minute: currentMinute });
  };

  return (
    <PopoverContent
      align={align}
      className={cn(
        "dm-card z-[110] w-[240px] p-3 rounded-[24px] border border-[#EAECF0] bg-white shadow-xl",
        className
      )}
    >
      <div className="grid grid-cols-3 gap-1.5">
        {/* Hours */}
        <div className="flex flex-col">
          <span className="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            Hour
          </span>
          <div className="max-h-[172px] overflow-y-auto py-1.5 space-y-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent,black_14%,black_86%,transparent)]">
            {hours12.map((h) => {
              const active = ctx.time !== null && currentHour12 === h;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => selectHour12(h)}
                  className={cn(
                    "w-full rounded-full py-1.5 text-center text-xs font-medium tabular-nums transition-all",
                    active
                      ? "bg-[#B55E27] text-white dark:border dark:border-[#E29763]/40 dark:bg-[#E29763]/20 dark:text-[#F0B489] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                      : "text-[#525866] hover:bg-[#F3F4F6] dark:text-[#989EAA] dark:hover:bg-white/[0.06] hover:text-[#20232B]"
                  )}
                >
                  {String(h).padStart(2, "0")}
                </button>
              );
            })}
          </div>
        </div>

        {/* Minutes */}
        <div className="flex flex-col">
          <span className="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            Min
          </span>
          <div className="max-h-[172px] overflow-y-auto py-1.5 space-y-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent,black_14%,black_86%,transparent)]">
            {minutes.map((m) => {
              const active = ctx.time !== null && currentMinute === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => selectMinute(m)}
                  className={cn(
                    "w-full rounded-full py-1.5 text-center text-xs font-medium tabular-nums transition-all",
                    active
                      ? "bg-[#B55E27] text-white dark:border dark:border-[#E29763]/40 dark:bg-[#E29763]/20 dark:text-[#F0B489] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                      : "text-[#525866] hover:bg-[#F3F4F6] dark:text-[#989EAA] dark:hover:bg-white/[0.06] hover:text-[#20232B]"
                  )}
                >
                  {String(m).padStart(2, "0")}
                </button>
              );
            })}
          </div>
        </div>

        {/* AM / PM */}
        <div className="flex flex-col">
          <span className="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            AM/PM
          </span>
          <div className="py-1.5 space-y-1.5">
            {(["am", "pm"] as const).map((p) => {
              const active = ctx.time !== null && currentPeriod === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => selectPeriod(p)}
                  className={cn(
                    "w-full rounded-full py-1.5 text-center text-xs font-semibold uppercase transition-all",
                    active
                      ? "bg-[#B55E27] text-white dark:border dark:border-[#E29763]/40 dark:bg-[#E29763]/20 dark:text-[#F0B489] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                      : "text-[#525866] hover:bg-[#F3F4F6] dark:text-[#989EAA] dark:hover:bg-white/[0.06] hover:text-[#20232B]"
                  )}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between border-t border-[#EAECF0] pt-2.5 text-xs">
        <button
          type="button"
          onClick={() => {
            const now = new Date();
            ctx.commit(
              snapToMinuteStep(
                { hour: now.getHours(), minute: now.getMinutes() },
                ctx.minuteStep
              )
            );
          }}
          className="rounded-full px-2.5 py-1 font-medium text-[#B55E27] dark:text-[#E8A677] hover:bg-[#FBF2EC] dark:hover:bg-[#E29763]/15 transition-colors"
        >
          Now
        </button>
        <button
          type="button"
          onClick={() => ctx.setOpen(false)}
          className="dm-pill-accent rounded-full bg-[#B55E27] px-3.5 py-1 text-xs font-medium text-white hover:bg-[#9E4F1E] transition-colors"
        >
          Done
        </button>
      </div>
    </PopoverContent>
  );
}
