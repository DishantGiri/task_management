"use client";

import { useEffect, useMemo, useState } from "react";
import {
  addMinutes,
  format,
  formatDistanceToNowStrict,
  isSameDay,
  isTomorrow,
} from "date-fns";
import {
  BellRing,
  LayeredCalendarClock,
  CalendarClock,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  HelpCircle,
  Loader2,
  Phone,
  Video,
  X,
} from "@/components/icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useChat } from "@/components/chat/chat-provider";
import { PersonAvatar } from "@/components/chat/chat-utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { ChatMeetingDTO, ChatMeetingResponse } from "@/lib/chat/types";

/* ------------------------------- helpers --------------------------------- */

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function meetingStatus(m: ChatMeetingDTO, now: number) {
  const start = new Date(m.startsAt).getTime();
  const end = start + m.durationMin * 60_000;
  if (m.cancelledAt) return { key: "cancelled" as const, label: "Cancelled" };
  if (now >= end) return { key: "ended" as const, label: "Ended" };
  if (now >= start) return { key: "live" as const, label: "Happening now" };
  const mins = (start - now) / 60_000;
  if (mins <= 60) {
    return {
      key: "soon" as const,
      label: `Starts in ${Math.max(1, Math.round(mins))} min`,
    };
  }
  return {
    key: "upcoming" as const,
    label: `In ${formatDistanceToNowStrict(new Date(start))}`,
  };
}

function formatWhen(m: ChatMeetingDTO) {
  const start = new Date(m.startsAt);
  const end = addMinutes(start, m.durationMin);
  const day = isSameDay(start, new Date())
    ? "Today"
    : isTomorrow(start)
    ? "Tomorrow"
    : format(start, "EEE, MMM d");
  return `${day} · ${format(start, "h:mm a")} – ${format(end, "h:mm a")}`;
}

function remindLabel(minutes: number) {
  if (minutes === 0) return "At start time";
  if (minutes === 1440) return "1 day before";
  if (minutes >= 60) return `${minutes / 60} hour before`;
  return `${minutes} min before`;
}

function icsDate(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsEscape(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => `\\${c}`);
}

function buildGoogleCalendarUrl(m: ChatMeetingDTO) {
  const start = new Date(m.startsAt);
  const end = addMinutes(start, m.durationMin);
  const detailsParts = [m.description, m.link ? `Join meeting: ${m.link}` : ""]
    .filter(Boolean)
    .join("\n\n");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: m.title,
    dates: `${icsDate(start)}/${icsDate(end)}`,
  });
  if (detailsParts) params.set("details", detailsParts);
  if (m.link) params.set("location", m.link);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function buildOutlookCalendarUrl(m: ChatMeetingDTO) {
  const start = new Date(m.startsAt);
  const end = addMinutes(start, m.durationMin);
  const body = [m.description, m.link ? `Join meeting: ${m.link}` : ""]
    .filter(Boolean)
    .join("\n\n");
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: m.title,
    startdt: start.toISOString(),
    enddt: end.toISOString(),
  });
  if (body) params.set("body", body);
  if (m.link) params.set("location", m.link);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

function copyMeetingInvite(m: ChatMeetingDTO) {
  const start = new Date(m.startsAt);
  const end = addMinutes(start, m.durationMin);
  const lines = [
    m.title,
    `When: ${format(start, "EEE, MMM d, yyyy · h:mm a")} – ${format(end, "h:mm a")}`,
    m.link ? `Join: ${m.link}` : "",
    m.description ? `\n${m.description}` : "",
  ].filter(Boolean);
  navigator.clipboard
    .writeText(lines.join("\n"))
    .then(() => toast.success("Meeting invite copied to clipboard"))
    .catch(() => toast.error("Could not copy invite"));
}

function downloadIcs(m: ChatMeetingDTO) {
  const start = new Date(m.startsAt);
  const end = addMinutes(start, m.durationMin);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Taskquay//Chat Meeting//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${m.id}@taskgar`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsEscape(m.title)}`,
    m.description
      ? `DESCRIPTION:${icsEscape(m.description + (m.link ? `\n\n${m.link}` : ""))}`
      : m.link
      ? `DESCRIPTION:${icsEscape(m.link)}`
      : "",
    m.link ? `LOCATION:${icsEscape(m.link)}` : "",
    m.link ? `URL:${m.link}` : "",
    ...(m.remindMinutes > 0
      ? [
          "BEGIN:VALARM",
          `TRIGGER:-PT${m.remindMinutes}M`,
          "ACTION:DISPLAY",
          `DESCRIPTION:${icsEscape(m.title)}`,
          "END:VALARM",
        ]
      : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${m.title.replace(/[^\w\- ]+/g, "").trim() || "meeting"}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------ calendar date ----------------------------- */

/** Tear-off calendar page: coloured month strip, big day, weekday. */
function CalendarDate({ date, muted }: { date: Date; muted?: boolean }) {
  return (
    <span
      aria-label={format(date, "EEEE, MMMM d")}
      className={cn(
        "relative flex w-12 shrink-0 flex-col overflow-hidden rounded-xl border text-center leading-none shadow-[0_1px_2px_rgba(15,23,42,0.08)]",
        muted
          ? "border-[#E5E7EB] bg-white dark:border-white/[0.08] dark:bg-[#202329]"
          : "border-[#EBD3C0] bg-white dark:border-[#E29763]/25 dark:bg-[#202329]"
      )}
    >
      <span
        className={cn(
          "relative py-[3px] text-[9px] font-bold uppercase tracking-[0.08em]",
          muted
            ? "bg-[#9CA3AF] text-white dark:bg-[#4B5563]"
            : "bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#1A120C]"
        )}
      >
        {/* binder rings */}
        <span className="absolute left-2 top-[-3px] h-[6px] w-[3px] rounded-full bg-white/70 dark:bg-black/30" aria-hidden />
        <span className="absolute right-2 top-[-3px] h-[6px] w-[3px] rounded-full bg-white/70 dark:bg-black/30" aria-hidden />
        {format(date, "MMM")}
      </span>
      <span
        className={cn(
          "pt-1 text-[19px] font-bold tabular-nums",
          muted ? "text-[#9CA3AF]" : "text-[#20232B] dark:text-[#F4F6FA]"
        )}
      >
        {format(date, "d")}
      </span>
      <span
        className={cn(
          "pb-1.5 pt-0.5 text-[8.5px] font-semibold uppercase tracking-wide",
          muted ? "text-[#B5BAC4]" : "text-[#8B919E]"
        )}
      >
        {format(date, "EEE")}
      </span>
    </span>
  );
}

/* ------------------------------ meeting card ------------------------------ */

const RSVP_OPTIONS: { value: ChatMeetingResponse; label: string; icon: typeof Check }[] = [
  { value: "GOING", label: "Going", icon: Check },
  { value: "MAYBE", label: "Maybe", icon: HelpCircle },
  { value: "DECLINED", label: "Can't go", icon: X },
];

export function MeetingCard({
  meeting,
  canManage,
  compact,
}: {
  meeting: ChatMeetingDTO;
  /** Organizer or group admin */
  canManage: boolean;
  compact?: boolean;
}) {
  const { me, rsvpMeeting, cancelMeeting, activeCalls, currentCall, joinCall } =
    useChat();
  const now = useNow(10_000);
  const status = meetingStatus(meeting, now);
  const mine = meeting.rsvps.find((r) => r.userId === me.id)?.response ?? null;
  const going = meeting.rsvps.filter((r) => r.response === "GOING");
  const maybe = meeting.rsvps.filter((r) => r.response === "MAYBE").length;
  const [busy, setBusy] = useState<ChatMeetingResponse | "cancel" | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [calMenuOpen, setCalMenuOpen] = useState(false);
  const inactive = status.key === "cancelled" || status.key === "ended";
  const hasStarted = now >= new Date(meeting.startsAt).getTime();
  const callRoomId = `meeting:${meeting.id}`;
  const liveRoom = activeCalls[callRoomId];
  const liveCount = liveRoom?.participants.length ?? 0;
  const inThisCall = currentCall?.roomId === callRoomId;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border bg-white dark:bg-[#1A1C22]",
        compact ? "w-[min(300px,100%)]" : "w-[min(360px,100%)]",
        status.key === "live"
          ? "border-[#B55E27]/50 dark:border-[#E29763]/50"
          : "border-[#ECEEF2] dark:border-white/[0.07]",
        inactive && "opacity-75"
      )}
    >
      <div className="flex items-start gap-3 p-3.5">
        <CalendarDate date={new Date(meeting.startsAt)} muted={inactive} />
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-[11px] font-semibold uppercase tracking-wide",
              status.key === "live" || status.key === "soon"
                ? "text-[#B55E27] dark:text-[#E29763]"
                : status.key === "cancelled"
                ? "text-red-500"
                : "text-[#8B919E]"
            )}
          >
            {status.label}
          </p>
          <p
            className={cn(
              "mt-0.5 text-[14px] font-semibold text-[#20232B] dark:text-[#F4F6FA]",
              status.key === "cancelled" && "line-through"
            )}
          >
            {meeting.title}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[12px] text-[#6B7280] dark:text-[#9AA1AD]">
            <Clock className="h-3 w-3 shrink-0" />
            {formatWhen(meeting)}
          </p>
          {meeting.remindMinutes > 0 && !inactive && (
            <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-[#9CA3AF]">
              <BellRing className="h-3 w-3 shrink-0" />
              Reminder {remindLabel(meeting.remindMinutes)}
            </p>
          )}
          {meeting.description && (
            <p className="mt-1.5 whitespace-pre-wrap text-[12.5px] text-[#525866] dark:text-[#AEB4C0]">
              {meeting.description}
            </p>
          )}
        </div>
      </div>

      {!inactive && (
        <div className="flex items-center gap-1.5 px-3.5 pb-3">
          {meeting.link ? (
            <a
              href={meeting.link}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[12.5px] font-semibold transition-colors",
                status.key === "live" || status.key === "soon"
                  ? "bg-[#B55E27] text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EBA77A]"
                  : "border border-[#EAECF0] text-[#20232B] hover:bg-[#F7F8FA] dark:border-white/[0.09] dark:text-[#E6E8EE] dark:hover:bg-white/[0.04]"
              )}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Join meeting
            </a>
          ) : (
            <>
              <button
                type="button"
                disabled={inThisCall}
                onClick={() =>
                  joinCall({
                    roomId: callRoomId,
                    conversationId: meeting.conversationId,
                    meetingId: meeting.id,
                    title: meeting.title,
                    initialVideo: true,
                  })
                }
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[12.5px] font-semibold transition-colors",
                  inThisCall
                    ? "cursor-default bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                    : liveCount > 0 || status.key === "live" || status.key === "soon"
                    ? "bg-[#B55E27] text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EBA77A]"
                    : "border border-[#EAECF0] text-[#20232B] hover:bg-[#F7F8FA] dark:border-white/[0.09] dark:text-[#E6E8EE] dark:hover:bg-white/[0.04]"
                )}
              >
                <Video className="h-3.5 w-3.5" />
                {inThisCall
                  ? "In call"
                  : liveCount > 0
                  ? `Join video call · ${liveCount} live`
                  : "Join video call"}
              </button>
              {!inThisCall && (
                <button
                  type="button"
                  title="Join with audio only"
                  aria-label="Join with audio only"
                  onClick={() =>
                    joinCall({
                      roomId: callRoomId,
                      conversationId: meeting.conversationId,
                      meetingId: meeting.id,
                      title: meeting.title,
                      initialVideo: false,
                    })
                  }
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#EAECF0] text-[#525866] transition-colors hover:bg-[#F7F8FA] hover:text-[#20232B] dark:border-white/[0.09] dark:text-[#9AA1AD] dark:hover:bg-white/[0.05] dark:hover:text-white"
                >
                  <Phone className="h-3.5 w-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 border-t border-[#F0F1F4] px-3.5 py-2.5 dark:border-white/[0.05]">
        <div className="flex -space-x-1.5">
          {going.slice(0, 4).map((r) => (
            <PersonAvatar key={r.userId} user={{ ...r.user, designation: null }} size="xs" />
          ))}
        </div>
        <span className="text-[11.5px] text-[#8B919E]">
          {going.length} going{maybe ? ` · ${maybe} maybe` : ""}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          {status.key !== "cancelled" && (
            <Popover open={calMenuOpen} onOpenChange={setCalMenuOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  title="Add to calendar"
                  aria-label="Add to calendar"
                  className="rounded-full p-1.5 text-[#9CA3AF] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                sideOffset={6}
                className="w-52 p-1.5"
              >
                <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Add to Calendar
                </div>
                <a
                  href={buildGoogleCalendarUrl(meeting)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setCalMenuOpen(false)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-[#20232B] transition-colors hover:bg-[#F5F6F8] dark:text-[#E6E8EE] dark:hover:bg-white/[0.06]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
                  Google Calendar
                </a>
                <a
                  href={buildOutlookCalendarUrl(meeting)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setCalMenuOpen(false)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-[#20232B] transition-colors hover:bg-[#F5F6F8] dark:text-[#E6E8EE] dark:hover:bg-white/[0.06]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-sky-500" />
                  Outlook Calendar
                </a>
                <button
                  type="button"
                  onClick={() => {
                    copyMeetingInvite(meeting);
                    setCalMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-[#20232B] transition-colors hover:bg-[#F5F6F8] dark:text-[#E6E8EE] dark:hover:bg-white/[0.06]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#737987]" />
                  Copy invite details
                </button>
                <div className="my-1 border-t border-[#F0F1F4] dark:border-white/[0.06]" />
                <button
                  type="button"
                  onClick={() => {
                    downloadIcs(meeting);
                    setCalMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-[#525866] transition-colors hover:bg-[#F5F6F8] dark:text-[#9AA1AD] dark:hover:bg-white/[0.06]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download .ics invite
                </button>
              </PopoverContent>
            </Popover>
          )}
          {canManage && !inactive && !hasStarted && (
            <button
              type="button"
              onClick={async () => {
                if (!confirmCancel) {
                  setConfirmCancel(true);
                  setTimeout(() => setConfirmCancel(false), 3000);
                  return;
                }
                setBusy("cancel");
                await cancelMeeting(meeting);
                setBusy(null);
              }}
              className={cn(
                "rounded-full px-2 py-1 text-[11.5px] font-medium transition-colors",
                confirmCancel
                  ? "bg-red-600 text-white"
                  : "text-[#9CA3AF] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
              )}
            >
              {busy === "cancel" ? "Cancelling…" : confirmCancel ? "Confirm cancel" : "Cancel"}
            </button>
          )}
        </div>
      </div>

      {!inactive && (
        <div className="grid grid-cols-3 gap-1 border-t border-[#F0F1F4] p-1.5 dark:border-white/[0.05]">
          {RSVP_OPTIONS.map((o) => {
            const active = mine === o.value;
            return (
              <button
                key={o.value}
                type="button"
                disabled={busy !== null}
                onClick={async () => {
                  setBusy(o.value);
                  await rsvpMeeting(meeting, o.value);
                  setBusy(null);
                }}
                aria-pressed={active}
                className={cn(
                  "flex items-center justify-center gap-1 rounded-lg py-1.5 text-[12px] font-medium transition-colors",
                  active
                    ? o.value === "DECLINED"
                      ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300"
                      : "bg-[#FBF2EC] text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#F0B489]"
                    : "text-[#525866] hover:bg-[#F5F6F8] dark:text-[#AEB4C0] dark:hover:bg-white/[0.04]"
                )}
              >
                {busy === o.value ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <o.icon className="h-3 w-3" />
                )}
                {o.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------------------------- schedule dialog ----------------------------- */

const DURATIONS = [15, 30, 45, 60, 90, 120];
const REMINDERS = [
  { value: 0, label: "At start time only" },
  { value: 5, label: "5 minutes before" },
  { value: 10, label: "10 minutes before" },
  { value: 15, label: "15 minutes before" },
  { value: 30, label: "30 minutes before" },
  { value: 60, label: "1 hour before" },
  { value: 1440, label: "1 day before" },
];

function nextHalfHour() {
  const d = new Date(Date.now() + 15 * 60_000);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60);
  return d;
}

function toLocalInput(d: Date, kind: "date" | "time") {
  return kind === "date" ? format(d, "yyyy-MM-dd") : format(d, "HH:mm");
}

const fieldClass =
  "dm-well h-10 w-full rounded-xl border border-[#E2E6EE] bg-white px-3.5 text-[13px] text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:outline-none focus:ring-2 focus:ring-[#B55E27]/15 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#E6E8EE] dark:[color-scheme:dark] dark:focus:border-[#E29763]/60";

export function ScheduleMeetingDialog({
  open,
  onOpenChange,
  conversationId,
  conversationLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: string;
  conversationLabel: string;
}) {
  const { createMeeting } = useChat();
  const initial = useMemo(() => nextHalfHour(), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(toLocalInput(initial, "date"));
  const [time, setTime] = useState(toLocalInput(initial, "time"));
  const [duration, setDuration] = useState(30);
  const [link, setLink] = useState("");
  const [description, setDescription] = useState("");
  const [remind, setRemind] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setDate(toLocalInput(initial, "date"));
    setTime(toLocalInput(initial, "time"));
    setDuration(30);
    setLink("");
    setDescription("");
    setRemind(10);
    setError(null);
    setBusy(false);
  }, [open, initial]);

  const startsAt = useMemo(() => {
    const d = new Date(`${date}T${time}`);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [date, time]);

  const submit = async () => {
    setError(null);
    if (!title.trim()) return setError("Give the meeting a title");
    if (!startsAt) return setError("Pick a valid date and time");
    if (startsAt.getTime() < Date.now() - 60_000) return setError("Pick a time in the future");
    if (link.trim() && !/^https?:\/\/\S+$/i.test(link.trim())) {
      return setError("Meeting link must start with https://");
    }
    setBusy(true);
    const ok = await createMeeting(conversationId, {
      title: title.trim(),
      description: description.trim() || undefined,
      startsAt: startsAt.toISOString(),
      durationMin: duration,
      link: link.trim() || undefined,
      remindMinutes: remind,
    });
    setBusy(false);
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px] gap-0 p-0">
        <DialogHeader className="px-6 pb-4 pt-6">
          <DialogTitle className="flex items-center gap-2 text-[17px]">
            <LayeredCalendarClock size={20} className="h-5 w-5" />
            Schedule a meeting
          </DialogTitle>
          <DialogDescription className="text-[12.5px]">
            Everyone in {conversationLabel} gets an invite and a reminder before it starts.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-3 px-6"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder="Title, e.g. Sprint planning"
            aria-label="Meeting title"
            className={fieldClass}
          />
          <div className="grid grid-cols-[1.3fr_1fr] gap-2">
            <label className="space-y-1">
              <span className="text-[11.5px] font-medium text-[#6B7280] dark:text-[#9AA1AD]">Date</span>
              <input
                type="date"
                value={date}
                min={format(new Date(), "yyyy-MM-dd")}
                onChange={(e) => setDate(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11.5px] font-medium text-[#6B7280] dark:text-[#9AA1AD]">Time</span>
              <input
                type="time"
                value={time}
                step={300}
                onChange={(e) => setTime(e.target.value)}
                className={fieldClass}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11.5px] font-medium text-[#6B7280] dark:text-[#9AA1AD]">Duration</span>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className={fieldClass}
              >
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d < 60 ? `${d} minutes` : d === 60 ? "1 hour" : `${d / 60} hours`}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11.5px] font-medium text-[#6B7280] dark:text-[#9AA1AD]">Reminder</span>
              <select
                value={remind}
                onChange={(e) => setRemind(Number(e.target.value))}
                className={fieldClass}
              >
                {REMINDERS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="space-y-1">
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="External link (Google Meet, Zoom…) — optional"
              aria-label="Meeting link"
              inputMode="url"
              className={fieldClass}
            />
            {!link.trim() && (
              <p className="px-1 text-[11px] text-[#8B919E]">
                Leave blank to use built-in Taskquay Video Call.
              </p>
            )}
          </div>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={2}
            placeholder="Agenda or notes — optional"
            aria-label="Meeting description"
            className={cn(fieldClass, "h-auto resize-none py-2.5")}
          />
          {startsAt && (
            <p className="text-[12px] text-[#6B7280] dark:text-[#9AA1AD]">
              {format(startsAt, "EEEE, MMMM d 'at' h:mm a")} ·{" "}
              {Intl.DateTimeFormat().resolvedOptions().timeZone}
            </p>
          )}
          {error && <p className="text-[12px] font-medium text-red-500">{error}</p>}
          <button type="submit" className="hidden" />
        </form>

        <div className="mt-4 flex justify-end gap-2 border-t border-[#EAECF0] px-6 py-4 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-full px-4 py-2 text-[13px] font-medium text-[#525866] hover:bg-[#F3F4F6] dark:text-[#AEB4C0] dark:hover:bg-white/[0.06]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            className="flex items-center gap-2 rounded-full bg-[#B55E27] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#9E4F1E] disabled:opacity-60 dark:bg-[#E29763] dark:text-[#1A120C]"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Schedule
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
