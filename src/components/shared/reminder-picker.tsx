"use client";

import { useId, useState } from "react";
import {
  addHours,
  addMinutes,
  format,
  setHours,
  setMinutes,
  subDays,
} from "date-fns";
import { Bell, BellRing } from "@/components/icons";
import { cn, getServerTodayStr } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  TimePicker,
  TimePickerContent,
  TimePickerInput,
} from "@/components/reui/time-picker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

function extractDatePart(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "yyyy-MM-dd");
}

function extractTimePart(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return format(d, "HH:mm");
}

function formatReminderChip(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Set reminder";
  return format(d, "MMM d, h:mm a");
}

export function ReminderPicker({
  value,
  dueDate,
  disabled = false,
  onChange,
  compact = false,
}: {
  value: string | null | undefined;
  dueDate?: string | null;
  disabled?: boolean;
  onChange: (nextIso: string | null) => void;
  compact?: boolean;
}) {
  const timeId = useId();
  const [open, setOpen] = useState(false);
  const [datePart, setDatePart] = useState(() => extractDatePart(value));
  const [timePart, setTimePart] = useState<string | null>(() =>
    extractTimePart(value)
  );

  const todayStr = getServerTodayStr();

  const applyPreset = (date: Date) => {
    const iso = date.toISOString();
    setDatePart(extractDatePart(iso));
    setTimePart(extractTimePart(iso));
    onChange(iso);
    setOpen(false);
  };

  const applyCustom = () => {
    if (!datePart) {
      onChange(null);
      setOpen(false);
      return;
    }
    const [y, m, d] = datePart.split("-").map(Number);
    const [hh, mm] = (timePart || "09:00").split(":").map(Number);
    const combined = new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
    if (Number.isNaN(combined.getTime())) return;
    onChange(combined.toISOString());
    setOpen(false);
  };

  const now = new Date();
  const tomorrow9am = setMinutes(
    setHours(new Date(now.getTime() + 86400000), 9),
    0
  );
  const oneDayBeforeDue = (() => {
    if (!dueDate) return null;
    const parsedDue = new Date(dueDate);
    if (Number.isNaN(parsedDue.getTime())) return null;
    const prev = setMinutes(setHours(subDays(parsedDue, 1), 9), 0);
    return prev > now ? prev : null;
  })();

  return (
    <div className="inline-flex items-center gap-1">
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (disabled) return;
          if (next) {
            setDatePart(extractDatePart(value) || todayStr);
            setTimePart(extractTimePart(value) || "09:00");
          }
          setOpen(next);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label={
              value
                ? `Reminder set for ${formatReminderChip(value)}`
                : "Set reminder"
            }
            title={
              value
                ? `Reminder: ${formatReminderChip(value)} (Email & Web App)`
                : "Set reminder (Email & Web App)"
            }
            className={cn(
              "relative inline-flex items-center justify-center rounded-full border transition-colors disabled:opacity-50",
              compact ? "h-7 w-7" : "h-9 w-9",
              value
                ? "border-[#B55E27]/40 bg-[#FBF2EC] text-[#9E4F1E] hover:bg-[#F7E6D8]"
                : "border-[#E2E6EE] bg-white text-[#737987] hover:border-[#B55E27]/50 hover:text-[#20232B]"
            )}
          >
            {value ? (
              <>
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#B55E27] dark:bg-[#E8A677]" />
              </>
            ) : (
              <Bell className="h-3.5 w-3.5 shrink-0" />
            )}
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          sideOffset={6}
          collisionPadding={16}
          className="w-[304px] max-w-[calc(100vw-2rem)] max-h-[min(480px,var(--radix-popover-content-available-height))] overflow-y-auto p-3.5 space-y-2.5"
        >
          <div>
            <p className="text-[13px] font-semibold text-[#20232B]">
              Schedule Reminder
            </p>
            <p className="text-[11.5px] text-[#737987] mt-0.5">
              Notifies you via <strong>Email</strong> and{" "}
              <strong>Web App</strong>.
            </p>
          </div>

          {/* 1-Click Quick Presets */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => applyPreset(addMinutes(new Date(), 15))}
              className="dm-pill rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-3 py-1.5 text-[11.5px] font-medium text-[#374151] hover:border-[#B55E27]/50 hover:bg-[#FBF2EC] hover:text-[#9E4F1E] transition-all text-center"
            >
              In 15 min
            </button>
            <button
              type="button"
              onClick={() => applyPreset(addHours(new Date(), 1))}
              className="dm-pill rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-3 py-1.5 text-[11.5px] font-medium text-[#374151] hover:border-[#B55E27]/50 hover:bg-[#FBF2EC] hover:text-[#9E4F1E] transition-all text-center"
            >
              In 1 hour
            </button>
            <button
              type="button"
              onClick={() => applyPreset(tomorrow9am)}
              className="dm-pill rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-3 py-1.5 text-[11.5px] font-medium text-[#374151] hover:border-[#B55E27]/50 hover:bg-[#FBF2EC] hover:text-[#9E4F1E] transition-all text-center col-span-2"
            >
              Tomorrow · 9:00 AM
            </button>
            {oneDayBeforeDue && (
              <button
                type="button"
                onClick={() => applyPreset(oneDayBeforeDue)}
                className="dm-pill rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-3 py-1.5 text-[11.5px] font-medium text-[#374151] hover:border-[#B55E27]/50 hover:bg-[#FBF2EC] hover:text-[#9E4F1E] transition-all text-center col-span-2"
              >
                1 day before due ({format(oneDayBeforeDue, "MMM d, 9:00 AM")})
              </button>
            )}
          </div>

          {/* Custom Date (Calendar DatePicker) + Time (ReUI Typable TimePicker) */}
          <div className="space-y-2.5 border-t border-[#EAECF0] pt-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#525866]">
                Date
              </label>
              <DatePicker
                value={datePart}
                minDate={todayStr}
                placeholder="Pick reminder date"
                align="end"
                clearable={false}
                onChange={setDatePart}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor={timeId}
                className="text-[11px] font-medium text-[#525866]"
              >
                Time
              </label>
              <TimePicker
                id={timeId}
                minuteStep={5}
                value={timePart}
                onValueChange={setTimePart}
              >
                <TimePickerInput />
                <TimePickerContent align="end" />
              </TimePicker>
              <p className="text-[10.5px] text-[#737987]">
                Type a time (e.g. 2:30 pm) or click the clock icon.
              </p>
            </div>
            <div className="flex items-center justify-between pt-1">
              {value ? (
                <button
                  type="button"
                  onClick={() => {
                    setDatePart("");
                    setTimePart(null);
                    onChange(null);
                    setOpen(false);
                  }}
                  className="text-[11px] font-medium text-red-600 hover:underline"
                >
                  Clear reminder
                </button>
              ) : (
                <span />
              )}
              <Button
                type="button"
                size="sm"
                className="h-8 px-3.5 text-xs"
                disabled={!datePart || !timePart}
                onClick={applyCustom}
              >
                Save Reminder
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
