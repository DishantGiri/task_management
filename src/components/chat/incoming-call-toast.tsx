"use client";

import { Phone, PhoneOff, Video } from "@/components/icons";
import { UserAvatar } from "@/components/ui/avatar";
import type { CallRoomSummaryDTO } from "@/lib/chat/types";

export function IncomingCallToast({
  room,
  from,
  audioOnly,
  onJoinVideo,
  onJoinAudio,
  onDecline,
}: {
  room: CallRoomSummaryDTO;
  from: { id: string; name: string; avatarUrl: string | null };
  audioOnly: boolean;
  onJoinVideo: () => void;
  onJoinAudio: () => void;
  onDecline: () => void;
}) {
  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto w-[364px] max-w-[calc(100vw-2rem)] rounded-[22px] border border-[#D5DCE6] bg-white p-3.5 shadow-[0_20px_48px_-16px_rgba(15,23,42,0.45)] dark:border-[#E29763]/30 dark:bg-[#14161B] dark:shadow-[0_22px_50px_-14px_rgba(0,0,0,0.9)]"
    >
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <span
            aria-hidden="true"
            className="absolute -inset-1 animate-ping rounded-full bg-[#22C55E]/30"
          />
          <UserAvatar
            name={from.name}
            avatarUrl={from.avatarUrl}
            seed={from.id}
            size="lg"
            className="relative ring-2 ring-[#22C55E]/60"
          />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
            {audioOnly ? "Incoming audio call" : "Incoming video call"}
          </p>
          <p className="truncate text-[14px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
            {room.title}
          </p>
          <p className="truncate text-[12px] text-[#6B7280] dark:text-[#989EAA]">
            Started by {from.name}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onDecline}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E2E6EE] px-3 text-xs font-medium text-[#525866] transition-colors hover:bg-red-50 hover:border-red-200 hover:text-red-600 dark:border-white/[0.09] dark:text-[#AEB4C0] dark:hover:bg-red-500/15 dark:hover:border-red-500/30 dark:hover:text-red-300"
        >
          <PhoneOff className="h-3.5 w-3.5" />
          Decline
        </button>
        {!audioOnly && (
          <button
            type="button"
            onClick={onJoinAudio}
            title="Join with audio only"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E2E6EE] bg-[#F7F8FA] px-3 text-xs font-medium text-[#20232B] transition-colors hover:bg-[#ECEFF4] dark:border-white/[0.09] dark:bg-white/[0.05] dark:text-[#ECEEF2] dark:hover:bg-white/[0.10]"
          >
            <Phone className="h-3.5 w-3.5" />
            Audio
          </button>
        )}
        <button
          type="button"
          onClick={audioOnly ? onJoinAudio : onJoinVideo}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500"
        >
          {audioOnly ? (
            <Phone className="h-3.5 w-3.5" />
          ) : (
            <Video className="h-3.5 w-3.5" />
          )}
          Join
        </button>
      </div>
    </div>
  );
}
