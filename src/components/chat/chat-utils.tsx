"use client";

import { useEffect, useState } from "react";
import { format, isSameDay, isSameYear, isYesterday, differenceInMinutes } from "date-fns";
import {
  Users,
} from "@/components/icons";
import { UserAvatar } from "@/components/ui/avatar";
import { plainText } from "@/components/chat/rich-text";
import {
  formatCallDurationShort,
  parseCallLogToken,
} from "@/lib/chat/call-log";
import { cn } from "@/lib/utils";
import type {
  ChatConversationDTO,
  ChatMessageDTO,
  ChatUser,
} from "@/lib/chat/types";

/** GIF / sticker tokens shared with task comments: [gif:url|label], [sticker:url|label] */
export const MEDIA_TOKEN_RE = /\[(gif|sticker):([^\]]+)\]/g;

export interface ChatMediaToken {
  kind: "gif" | "sticker";
  url: string;
  label: string;
}

export function extractMediaTokens(content: string): {
  text: string;
  media: ChatMediaToken[];
} {
  const media: ChatMediaToken[] = [];
  const text = content
    .replace(MEDIA_TOKEN_RE, (match, kind: string, payload: string) => {
      const [rawUrl, rawLabel] = payload.split("|");
      const url = (rawUrl || "").trim();
      if (!/^https:\/\/[^\s]+$/i.test(url)) return match;
      media.push({
        kind: kind as "gif" | "sticker",
        url,
        label: (rawLabel || (kind === "gif" ? "GIF" : "Sticker")).trim(),
      });
      return "";
    })
    .trim();
  return { text, media };
}

/** A feed post shared into chat: `[post:<id>]`, optionally followed by a note. */
const POST_SHARE_RE = /^\[post:([A-Za-z0-9_-]{6,64})\]\s*/;
/** Older shares were plain text: "<Sharer> shared a post by <Author>", preview, link. */
const LEGACY_SHARE_RE = /^[^\n]+ shared a post by [^\n]+\n/;
const FEED_POST_LINK_RE = /https?:\/\/[^\s/]+\/feed\?post=([A-Za-z0-9_-]{6,64})(?![A-Za-z0-9_-])/;

export function postShareContent(postId: string): string {
  return `[post:${postId}]`;
}

export function feedPostHref(postId: string): string {
  return `/feed?post=${encodeURIComponent(postId)}`;
}

/**
 * Detects a shared feed post in a chat message. `share` is true for share
 * messages (new token or the legacy text format), which render as a post card
 * in place of the text; otherwise a pasted feed link gets a card under the text.
 */
export function parseSharedPost(
  content: string,
): { postId: string; share: boolean; note: string } | null {
  const token = content.match(POST_SHARE_RE);
  if (token) {
    return { postId: token[1], share: true, note: content.slice(token[0].length).trim() };
  }
  const link = content.match(FEED_POST_LINK_RE);
  if (!link) return null;
  return { postId: link[1], share: LEGACY_SHARE_RE.test(content), note: "" };
}

/** One-line preview for lists, toasts and notifications. */
export function messagePreview(
  msg: Pick<ChatMessageDTO, "content" | "attachments" | "deletedAt"> &
    Partial<Pick<ChatMessageDTO, "type" | "meeting">>,
  max = 120
): string {
  if (msg.deletedAt) return "Message deleted";
  if (msg.type === "MEETING") return `📅 ${msg.meeting?.title ?? msg.content}`;
  const callLog = parseCallLogToken(msg.content);
  if (callLog) {
    const label = callLog.mode === "video" ? "Video call" : "Audio call";
    if (callLog.status === "live") {
      return `Ongoing ${label.toLowerCase()}`;
    }
    if (callLog.status === "declined") {
      return callLog.declinedByName
        ? `Call declined by ${callLog.declinedByName}`
        : `Declined ${label.toLowerCase()}`;
    }
    if (callLog.status === "missed") {
      return `Missed ${label.toLowerCase()}`;
    }
    const dur =
      callLog.durationSec && callLog.durationSec > 0
        ? ` · ${formatCallDurationShort(callLog.durationSec)}`
        : "";
    return `${label}${dur}`;
  }
  const shared = parseSharedPost(msg.content);
  if (shared?.share) {
    const label = shared.note ? `Shared a post: ${plainText(shared.note)}` : "Shared a post";
    return label.length > max ? `${label.slice(0, max - 1)}…` : label;
  }
  const { text, media } = extractMediaTokens(msg.content);
  let out = plainText(text).replace(/\s+/g, " ");
  if (!out) {
    if (media.length) out = media[0].kind === "gif" ? "GIF" : "Sticker";
    else if (msg.attachments?.length) {
      const images = msg.attachments.filter((a) => a.mimeType.startsWith("image/"));
      out =
        images.length === msg.attachments.length
          ? images.length === 1
            ? "📷 Photo"
            : `📷 ${images.length} photos`
          : msg.attachments.length === 1
          ? `📎 ${msg.attachments[0].fileName}`
          : `📎 ${msg.attachments.length} files`;
    }
  }
  return out.length > max ? `${out.slice(0, max - 1)}…` : out;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function otherMembers(conv: ChatConversationDTO, meId: string): ChatUser[] {
  return conv.members.filter((m) => m.userId !== meId).map((m) => m.user);
}

export function conversationTitle(conv: ChatConversationDTO, meId: string): string {
  if (conv.type === "GROUP") return conv.name || "Untitled group";
  const others = otherMembers(conv, meId);
  return others[0]?.name ?? "Just you";
}

export function conversationSubtitle(
  conv: ChatConversationDTO,
  meId: string
): string {
  if (conv.type === "GROUP") {
    return `${conv.members.length} member${conv.members.length === 1 ? "" : "s"}`;
  }
  return otherMembers(conv, meId)[0]?.designation || "Direct message";
}

/** "3:42 PM", "Yesterday", "Mon", "Dec 2", "Dec 2, 2025" */
export function formatListTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (isSameDay(d, now)) return format(d, "h:mm a");
  if (isYesterday(d)) return "Yesterday";
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  if (days < 7) return format(d, "EEE");
  if (isSameYear(d, now)) return format(d, "MMM d");
  return format(d, "MMM d, yyyy");
}

export function formatDayDivider(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (isSameDay(d, now)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  if (isSameYear(d, now)) return format(d, "EEEE, MMMM d");
  return format(d, "EEEE, MMMM d, yyyy");
}

export function formatMessageTime(iso: string): string {
  return format(new Date(iso), "h:mm a");
}

export function shouldGroupWith(
  prev: { senderId: string; createdAt: string; type: string } | undefined,
  cur: { senderId: string; createdAt: string; type: string }
): boolean {
  if (!prev || prev.type === "SYSTEM" || cur.type === "SYSTEM") return false;
  if (prev.senderId !== cur.senderId) return false;
  const a = new Date(prev.createdAt);
  const b = new Date(cur.createdAt);
  return isSameDay(a, b) && differenceInMinutes(b, a) < 5;
}

export function PresenceDot({
  online,
  className,
}: {
  online: boolean;
  className?: string;
}) {
  return (
    <span
      aria-label={online ? "Online" : "Offline"}
      className={cn(
        "absolute -bottom-0.5 -right-0.5 block rounded-full border-2 border-white dark:border-[#13151A]",
        online ? "bg-[#22A06B]" : "bg-[#C4C9D4] dark:bg-[#3A3F4B]",
        className
      )}
    />
  );
}

export function ConversationAvatar({
  conv,
  meId,
  online,
  size = "md",
}: {
  conv: ChatConversationDTO;
  meId: string;
  online?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [conv.avatarUrl]);

  const box = { sm: "h-8 w-8", md: "h-10 w-10", lg: "h-12 w-12" }[size];
  const dot = { sm: "h-2.5 w-2.5", md: "h-3 w-3", lg: "h-3.5 w-3.5" }[size];

  if (conv.type === "GROUP") {
    const initials = (conv.name || "G")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("");
    const showImage = Boolean(conv.avatarUrl) && !imgFailed;
    return (
      <span
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden rounded-[14px] font-semibold text-white",
          box,
          size === "sm" ? "text-[11px]" : "text-[13px]",
          showImage && "border border-[#EAECF0] dark:border-white/[0.10]"
        )}
        style={showImage ? undefined : { backgroundColor: conv.color }}
        aria-hidden
      >
        {showImage ? (
          <img
            src={conv.avatarUrl!}
            alt=""
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          initials || <Users className="h-4 w-4" />
        )}
      </span>
    );
  }

  const other = otherMembers(conv, meId)[0];
  return (
    <span className={cn("relative shrink-0", box)}>
      <UserAvatar
        name={other?.name ?? "?"}
        avatarUrl={other?.avatarUrl}
        seed={other?.id}
        size="lg"
        className={cn(box)}
      />
      {online !== undefined && <PresenceDot online={online} className={dot} />}
    </span>
  );
}

export function PersonAvatar({
  user,
  online,
  size = "md",
}: {
  user: ChatUser;
  online?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const box = { xs: "h-6 w-6", sm: "h-8 w-8", md: "h-9 w-9", lg: "h-10 w-10" }[size];
  return (
    <span className={cn("relative shrink-0", box)}>
      <UserAvatar
        name={user.name}
        avatarUrl={user.avatarUrl}
        seed={user.id}
        size={size === "xs" ? "sm" : "lg"}
        className={box}
      />
      {online !== undefined && (
        <PresenceDot online={online} className="h-2.5 w-2.5" />
      )}
    </span>
  );
}
