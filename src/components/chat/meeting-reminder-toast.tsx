"use client";

import { format } from "date-fns";
import {
  CalendarClock,
  ExternalLink,
  Video,
  X,
} from "@/components/icons";
import type { ChatMeetingDTO } from "@/lib/chat/types";

export function MeetingReminderToast({
  meeting,
  phase,
  conversationTitle,
  onOpenChat,
  onJoinCall,
  onDismiss,
}: {
  meeting: ChatMeetingDTO;
  phase: "soon" | "now";
  conversationTitle: string;
  onOpenChat: () => void;
  onJoinCall?: () => void;
  onDismiss: () => void;
}) {
  const start = new Date(meeting.startsAt);
  const mins = Math.max(1, Math.round((start.getTime() - Date.now()) / 60_000));
  const when =
    phase === "now"
      ? "Starting now"
      : mins >= 60
      ? `Starts at ${format(start, "h:mm a")}`
      : `Starts in ${mins} min`;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto w-[356px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#EAECF0] bg-white p-3 shadow-[0_18px_40px_-18px_rgba(15,23,42,0.45)] dark:border-white/[0.08] dark:bg-[#17191E] dark:shadow-[0_20px_44px_-18px_rgba(0,0,0,0.85)]"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#1A120C]">
          <CalendarClock className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={
              phase === "now"
                ? "text-[11.5px] font-semibold uppercase tracking-wide text-[#B55E27] dark:text-[#E29763]"
                : "text-[11.5px] font-medium text-[#6B7280] dark:text-[#9AA1AD]"
            }
          >
            {when}
          </p>
          <p className="truncate text-[13.5px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
            {meeting.title}
          </p>
          <p className="truncate text-[12px] text-[#6B7280] dark:text-[#9AA1AD]">
            {format(start, "h:mm a")} · {meeting.durationMin} min · {conversationTitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="shrink-0 rounded-full p-1 text-[#9CA3AF] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:hover:bg-white/[0.06] dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-2.5 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            onOpenChat();
            onDismiss();
          }}
          className="rounded-full border border-[#EAECF0] px-3 py-1.5 text-[12.5px] font-medium text-[#20232B] transition-colors hover:bg-[#F7F8FA] dark:border-white/[0.09] dark:text-[#E6E8EE] dark:hover:bg-white/[0.05]"
        >
          Open chat
        </button>
        {meeting.link ? (
          <a
            href={meeting.link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onDismiss}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#B55E27] px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EBA77A]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Join meeting
          </a>
        ) : onJoinCall ? (
          <button
            type="button"
            onClick={() => {
              onJoinCall();
              onDismiss();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#B55E27] px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EBA77A]"
          >
            <Video className="h-3.5 w-3.5" />
            Join video call
          </button>
        ) : null}
      </div>
    </div>
  );
}
