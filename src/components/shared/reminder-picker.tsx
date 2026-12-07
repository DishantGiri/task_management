"use client";

import { useState } from "react";
import { addHours, addMinutes, format, setHours, setMinutes, subDays } from "date-fns";
import { BellRing, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "yyyy-MM-dd'T'HH:mm");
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
  const [open, setOpen] = useState(false);
  const [localInput, setLocalInput] = useState(() => toLocalDateTimeInput(value));

  const applyPreset = (date: Date) => {
    const iso = date.toISOString();
    setLocalInput(toLocalDateTimeInput(iso));
    onChange(iso);
    setOpen(false);
  };

  const applyCustom = () => {
    if (!localInput) {
      onChange(null);
      setOpen(false);
      return;
    }
    const parsed = new Date(localInput);
    if (Number.isNaN(parsed.getTime())) return;
    onChange(parsed.toISOString());
    setOpen(false);
  };

  const now = new Date();
  const tomorrow9am = setMinutes(setHours(new Date(now.getTime() + 86400000), 9), 0);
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
          if (next) setLocalInput(toLocalDateTimeInput(value));
          setOpen(next);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border text-xs font-medium transition-colors disabled:opacity-50",
              compact ? "h-7 px-2" : "h-8 px-2.5",
              value
                ? "border-[#635BDB]/40 bg-[#F0EFFF] text-[#5148C9] hover:bg-[#E4E2FF]"
                : "border-[#E2E6EE] bg-white text-[#525866] hover:border-[#635BDB]/50 hover:text-[#20232B]"
            )}
            title="Set reminder (sent via Email & Web App)"
          >
            <BellRing className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate max-w-[135px]">
              {value ? formatReminderChip(value) : "Set reminder"}
            </span>
          </button>
        </PopoverTrigger>

        <PopoverContent align="end" className="w-[270px] p-3 space-y-3">
          <div>
            <p className="text-xs font-semibold text-[#20232B]">
              Schedule Reminder
            </p>
            <p className="text-[11px] text-[#737987] mt-0.5">
              Notifies you on both <strong>Email</strong> and{" "}
              <strong>Web App</strong>.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset(addMinutes(new Date(), 15))}
              className="rounded-md border border-[#EAECF0] bg-[#F7F8FA] px-2 py-1.5 text-[11px] font-medium text-[#374151] hover:border-[#635BDB] hover:bg-[#F0EFFF] hover:text-[#5148C9] transition-colors text-left"
            >
              In 15 min
            </button>
            <button
              type="button"
              onClick={() => applyPreset(addHours(new Date(), 1))}
              className="rounded-md border border-[#EAECF0] bg-[#F7F8FA] px-2 py-1.5 text-[11px] font-medium text-[#374151] hover:border-[#635BDB] hover:bg-[#F0EFFF] hover:text-[#5148C9] transition-colors text-left"
            >
              In 1 hour
            </button>
            <button
              type="button"
              onClick={() => applyPreset(tomorrow9am)}
              className="rounded-md border border-[#EAECF0] bg-[#F7F8FA] px-2 py-1.5 text-[11px] font-medium text-[#374151] hover:border-[#635BDB] hover:bg-[#F0EFFF] hover:text-[#5148C9] transition-colors text-left col-span-2"
            >
              Tomorrow · 9:00 AM
            </button>
            {oneDayBeforeDue && (
              <button
                type="button"
                onClick={() => applyPreset(oneDayBeforeDue)}
                className="rounded-md border border-[#EAECF0] bg-[#F7F8FA] px-2 py-1.5 text-[11px] font-medium text-[#374151] hover:border-[#635BDB] hover:bg-[#F0EFFF] hover:text-[#5148C9] transition-colors text-left col-span-2"
              >
                1 day before due ({format(oneDayBeforeDue, "MMM d, 9:00 AM")})
              </button>
            )}
          </div>

          <div className="space-y-1.5 border-t border-[#EAECF0] pt-2.5">
            <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#525866]">
              <Clock className="h-3 w-3" />
              Custom date &amp; time
            </label>
            <input
              type="datetime-local"
              value={localInput}
              onChange={(e) => setLocalInput(e.target.value)}
              className="h-8 w-full rounded-md border border-[#E2E6EE] bg-white px-2 text-xs text-[#20232B] focus:border-[#635BDB] focus:outline-none"
            />
            <div className="flex items-center justify-between pt-1">
              {value ? (
                <button
                  type="button"
                  onClick={() => {
                    setLocalInput("");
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
                className="h-7 px-3 text-xs"
                disabled={!localInput}
                onClick={applyCustom}
              >
                Save
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {value && !disabled && (
        <button
          type="button"
          onClick={() => onChange(null)}
          title="Clear reminder"
          aria-label="Clear reminder"
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-red-50 hover:text-red-600 transition-colors"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
