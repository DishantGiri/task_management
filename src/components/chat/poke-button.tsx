"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useChat } from "@/components/chat/chat-provider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const COOLDOWN_MS = 30_000;
const GROUP_COOLDOWN_MS = 60_000;
// Shared across every PokeButton so the same person can't be spammed from two places.
const lastPokedAt = new Map<string, number>();

export function PokeButton({
  userId,
  conversationId,
  name,
  variant = "icon",
  className,
}: {
  /** Poke one person… */
  userId?: string;
  /** …or everyone else in a group chat. */
  conversationId?: string;
  name: string;
  variant?: "icon" | "pill" | "tile";
  className?: string;
}) {
  const { poke, pokeGroup, me } = useChat();
  const isGroup = Boolean(conversationId);
  const key = isGroup ? `group:${conversationId}` : userId ?? "";
  const windowMs = isGroup ? GROUP_COOLDOWN_MS : COOLDOWN_MS;
  const [busy, setBusy] = useState(false);
  const [wiggle, setWiggle] = useState(false);
  const [, force] = useState(0);

  const remaining = Math.max(0, windowMs - (Date.now() - (lastPokedAt.get(key) ?? 0)));
  const cooling = remaining > 0;

  // Re-render when the cooldown ends.
  useEffect(() => {
    if (!cooling) return;
    const t = setTimeout(() => force((n) => n + 1), remaining + 50);
    return () => clearTimeout(t);
  }, [cooling, remaining]);

  if (!key || (!isGroup && userId === me.id)) return null;

  const first = name.replace(/\s*\(.*\)\s*$/, "").split(" ")[0];
  const label = isGroup
    ? cooling
      ? "Buzzed everyone"
      : "Buzz everyone in this group"
    : cooling
    ? `Buzzed ${first}`
    : `Buzz ${first}`;

  const onClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy || cooling) return;
    setBusy(true);
    setWiggle(true);
    setTimeout(() => setWiggle(false), 600);
    const ok = isGroup
      ? await pokeGroup(conversationId!, name)
      : await poke(userId!, name);
    if (ok) lastPokedAt.set(key, Date.now());
    setBusy(false);
  };

  const icon = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/buzz-comic.svg"
      alt=""
      aria-hidden="true"
      className={cn(
        "shrink-0 object-contain transition-transform",
        variant === "icon"
          ? "h-5 w-5"
          : variant === "tile"
          ? "h-6 w-6"
          : "h-4 w-4",
        wiggle && "animate-[poke-wiggle_0.6s_ease-in-out]"
      )}
      style={{ transformOrigin: "50% 60%" }}
    />
  );

  if (variant === "tile") {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={busy || cooling}
        className={cn(
          "dm-well flex flex-col items-center gap-1 rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] py-2.5 text-[11.5px] font-medium text-[#525866] transition-colors hover:bg-[#F3F4F6] disabled:opacity-60 dark:border-white/[0.06] dark:bg-white/[0.025] dark:text-[#AEB4C0] dark:hover:bg-white/[0.05]",
          className
        )}
      >
        {icon}
        {cooling ? "Buzzed" : isGroup ? "Buzz all" : "Buzz"}
      </button>
    );
  }

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={busy || cooling}
        aria-label={label}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] px-2.5 py-1 text-[11.5px] font-medium text-[#525866] transition-colors hover:border-[#B55E27]/40 hover:text-[#B55E27] disabled:opacity-60 dark:border-white/[0.08] dark:text-[#AEB4C0] dark:hover:border-[#E29763]/40 dark:hover:text-[#E29763]",
          className
        )}
      >
        {icon}
        {cooling ? "Buzzed" : "Buzz"}
      </button>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          disabled={busy || cooling}
          aria-label={label}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full text-[#737987] transition-colors hover:bg-[#F3F4F6] hover:text-[#B55E27] disabled:opacity-50 dark:text-[#8B919E] dark:hover:bg-white/[0.06] dark:hover:text-[#E29763]",
            className
          )}
        >
          {icon}
        </button>
      </TooltipTrigger>
      <TooltipContent className="text-[12px]">
        {cooling ? `${label} · wait a moment` : label}
      </TooltipContent>
    </Tooltip>
  );
}
