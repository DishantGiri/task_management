"use client";

import { useState } from "react";
import {
  X,
  Zap,
} from "@/components/icons";
import { UserAvatar } from "@/components/ui/avatar";

export function PokeToast({
  from,
  group,
  onPokeBack,
  onOpenGroup,
  onDismiss,
}: {
  from: { id: string; name: string; avatarUrl: string | null };
  group?: { id: string; name: string; color: string } | null;
  onPokeBack: () => Promise<boolean>;
  onOpenGroup?: () => void;
  onDismiss: () => void;
}) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const first = from.name.replace(/\s*\(.*\)\s*$/, "").split(" ")[0];

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto flex w-[356px] max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-[#EAECF0] bg-white p-3 pr-2.5 shadow-[0_18px_40px_-18px_rgba(15,23,42,0.45)] dark:border-white/[0.08] dark:bg-[#17191E] dark:shadow-[0_20px_44px_-18px_rgba(0,0,0,0.85)]"
    >
      <span className="relative shrink-0">
        <UserAvatar
          name={from.name}
          avatarUrl={from.avatarUrl}
          seed={from.id}
          size="lg"
        />
        <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#B55E27] text-white dark:border-[#17191E] dark:bg-[#E29763] dark:text-[#1A120C]">
          <Zap
            className="h-2.5 w-2.5 animate-[poke-wiggle_0.7s_ease-in-out_2]"
            style={{ transformOrigin: "70% 90%" }}
          />
        </span>
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
          {from.name}
        </p>
        {group ? (
          <p className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-[#6B7280] dark:text-[#9AA1AD]">
            <span className="shrink-0">buzzed everyone in</span>
            <span
              className="h-2 w-2 shrink-0 rounded-[3px]"
              style={{ backgroundColor: group.color }}
              aria-hidden
            />
            <span className="truncate font-medium text-[#20232B] dark:text-[#E6E8EE]">
              {group.name}
            </span>
          </p>
        ) : (
          <p className="text-[12.5px] text-[#6B7280] dark:text-[#9AA1AD]">
            buzzed you ⚡
          </p>
        )}
      </div>

      {group && onOpenGroup ? (
        <button
          type="button"
          onClick={() => {
            onOpenGroup();
            onDismiss();
          }}
          className="shrink-0 rounded-full bg-[#B55E27] px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EBA77A]"
        >
          Open chat
        </button>
      ) : (
        <button
          type="button"
          disabled={state !== "idle"}
          onClick={async () => {
            setState("sending");
            const ok = await onPokeBack();
            setState(ok ? "sent" : "idle");
            if (ok) setTimeout(onDismiss, 900);
          }}
          className="shrink-0 rounded-full bg-[#B55E27] px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#9E4F1E] disabled:opacity-70 dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EBA77A]"
        >
          {state === "sent"
            ? "Buzzed!"
            : state === "sending"
              ? "Buzzing…"
              : `Buzz ${first} back`}
        </button>
      )}

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="shrink-0 self-start rounded-full p-1 text-[#9CA3AF] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:hover:bg-white/[0.06] dark:hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
