"use client";

import { useEffect, useState } from "react";
import {
  ChevronDown,
  Pin,
  PinOff,
} from "@/components/icons";
import { useChat } from "@/components/chat/chat-provider";
import {
  PersonAvatar,
  formatListTime,
  messagePreview,
} from "@/components/chat/chat-utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function PinnedBar({
  conversationId,
  compact,
}: {
  conversationId: string;
  compact?: boolean;
}) {
  const { pins, loadPins, setMessagePinned, focusMessage } = useChat();
  const [open, setOpen] = useState(false);
  const list = pins[conversationId];

  useEffect(() => {
    void loadPins(conversationId);
  }, [conversationId, loadPins]);

  if (!list?.length) return null;
  const latest = list[0];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={
            "flex w-full shrink-0 items-center gap-2.5 border-b border-[#EAECF0] bg-[#FBFBFC] py-2 text-left transition-colors hover:bg-[#F5F6F8] dark:border-white/[0.06] dark:bg-[#111216] dark:hover:bg-[#15171C] " +
            (compact ? "px-3" : "px-5")
          }
        >
          <Pin className="h-3.5 w-3.5 shrink-0 rotate-45 text-[#B55E27] dark:text-[#E29763]" />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-semibold text-[#B55E27] dark:text-[#E29763]">
              {list.length === 1 ? "Pinned message" : `${list.length} pinned messages`}
            </span>
            <span className="block truncate text-[12.5px] text-[#525866] dark:text-[#AEB4C0]">
              <span className="font-medium text-[#20232B] dark:text-[#E6E8EE]">
                {latest.sender.name.split(" ")[0]}:
              </span>{" "}
              {latest.type === "MEETING"
                ? `📅 ${latest.meeting?.title ?? latest.content}`
                : messagePreview(latest, 140)}
            </span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-[min(420px,calc(100vw-2rem))] p-1.5">
        <p className="px-2.5 pb-1.5 pt-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
          Pinned in this conversation
        </p>
        <ul className="max-h-[340px] space-y-0.5 overflow-y-auto">
          {list.map((m) => (
            <li
              key={m.id}
              className="group flex items-start gap-2.5 rounded-xl px-2.5 py-2 hover:bg-[#F5F6F8] dark:hover:bg-white/[0.04]"
            >
              <PersonAvatar user={m.sender} size="xs" />
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => {
                  setOpen(false);
                  focusMessage(conversationId, m.id);
                }}
              >
                <span className="flex items-baseline gap-2">
                  <span className="truncate text-[12.5px] font-semibold text-[#20232B] dark:text-[#E6E8EE]">
                    {m.sender.name}
                  </span>
                  <span className="shrink-0 text-[10.5px] text-[#9CA3AF]">
                    {formatListTime(m.createdAt)}
                  </span>
                </span>
                <span className="line-clamp-2 text-[12.5px] text-[#525866] dark:text-[#AEB4C0]">
                  {m.type === "MEETING"
                    ? `📅 ${m.meeting?.title ?? m.content}`
                    : messagePreview(m, 220)}
                </span>
                <span className="mt-0.5 block text-[10.5px] text-[#9CA3AF]">
                  Pinned by {m.pinnedBy?.name.split(" ")[0] ?? "someone"} · Jump to message
                </span>
              </button>
              <button
                type="button"
                aria-label="Unpin"
                title="Unpin"
                onClick={() => void setMessagePinned(m.id, false)}
                className="shrink-0 rounded-full p-1.5 text-[#9CA3AF] opacity-0 transition-opacity hover:bg-[#EAECF0] hover:text-[#20232B] focus:opacity-100 group-hover:opacity-100 dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <PinOff className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
