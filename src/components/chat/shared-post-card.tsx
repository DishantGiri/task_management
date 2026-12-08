"use client";

import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Share2 } from "@/components/icons";
import { UserAvatar } from "@/components/ui/avatar";
import { feedPostHref } from "@/components/chat/chat-utils";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { ChatAttachmentDTO } from "@/lib/chat/types";

interface SharedPost {
  id: string;
  content: string;
  createdAt: string;
  edited: boolean;
  author: { id: string; name: string; avatarUrl: string | null; designation: string | null };
  uploads: ChatAttachmentDTO[];
}

type LoadState =
  | { state: "loading" }
  | { state: "ready"; post: SharedPost }
  | { state: "missing" }
  | { state: "error" };

// One request per post for the whole session, shared by /chat and the floating bubble.
const cache = new Map<string, Promise<SharedPost | null>>();

function loadPost(id: string): Promise<SharedPost | null> {
  let pending = cache.get(id);
  if (!pending) {
    pending = fetch(`/api/social/posts/${encodeURIComponent(id)}`, { cache: "no-store" }).then(
      async (res) => {
        if (res.status === 404 || res.status === 403) return null;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return ((await res.json()) as { data: SharedPost }).data;
      },
    );
    // Network or server errors are not cached, so the next mount retries.
    pending.catch(() => cache.delete(id));
    cache.set(id, pending);
  }
  return pending;
}

function useSharedPost(id: string): LoadState {
  const [result, setResult] = useState<{ id: string; value: LoadState }>({
    id,
    value: { state: "loading" },
  });
  useEffect(() => {
    let alive = true;
    loadPost(id).then(
      (post) => alive && setResult({ id, value: post ? { state: "ready", post } : { state: "missing" } }),
      () => alive && setResult({ id, value: { state: "error" } }),
    );
    return () => {
      alive = false;
    };
  }, [id]);
  return result.id === id ? result.value : { state: "loading" };
}

const TOKEN_RE = /(@\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s]+)/g;

function PostBody({
  content,
  meId,
  onOpenPerson,
}: {
  content: string;
  meId: string;
  onOpenPerson?: (userId: string) => void;
}) {
  const parts: ReactNode[] = content.split(TOKEN_RE).map((part, i) => {
    const mention = part.match(/^@\[([^\]]+)\]\(([^)]+)\)$/);
    if (mention) {
      const isMe = mention[2] === meId;
      const className = cn(
        "rounded-md px-1 py-px font-semibold",
        isMe
          ? "bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#1A120C]"
          : "bg-[#FBF2EC] text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#F0B489]",
      );
      if (isMe || !onOpenPerson)
        return (
          <span key={i} className={className}>
            @{mention[1]}
          </span>
        );
      return (
        <button
          key={i}
          type="button"
          title={`Message ${mention[1]}`}
          onClick={(e) => {
            e.stopPropagation();
            onOpenPerson(mention[2]);
          }}
          onKeyDown={(e) => e.stopPropagation()}
          className={cn(
            className,
            "cursor-pointer underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/50",
          )}
        >
          @{mention[1]}
        </button>
      );
    }
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="break-all text-[#B55E27] underline decoration-[#B55E27]/40 underline-offset-2 hover:decoration-current dark:text-[#E29763] dark:decoration-[#E29763]/40"
        >
          {part}
        </a>
      );
    }
    return part;
  });
  return (
    <p className="line-clamp-[8] whitespace-pre-wrap break-words text-[13.5px] leading-[1.5] text-[#20232B] dark:text-[#E6E8EE]">
      {parts}
    </p>
  );
}

function PostImages({
  uploads,
  compact,
  onOpenFile,
}: {
  uploads: ChatAttachmentDTO[];
  compact: boolean;
  onOpenFile: (files: ChatAttachmentDTO[], index: number) => void;
}) {
  const images = uploads.filter(
    (u) => u.mimeType.startsWith("image/") && !u.mimeType.includes("svg"),
  );
  if (!images.length) return null;
  const shown = images.slice(0, 4);
  const single = shown.length === 1;
  return (
    <div
      className={cn(
        "grid gap-0.5 overflow-hidden border-t border-[#ECEEF2] bg-[#EEF0F4] dark:border-white/[0.06] dark:bg-white/[0.04]",
        !single && "grid-cols-2",
      )}
    >
      {shown.map((img, i) => (
        <button
          key={img.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenFile(images, i);
          }}
          onKeyDown={(e) => e.stopPropagation()}
          aria-label={`Open ${img.fileName}`}
          className={cn(
            "group/img relative block overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B55E27]/60",
            shown.length === 3 && i === 0 && "row-span-2",
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={img.url}
            alt={img.fileName}
            loading="lazy"
            className={cn(
              "block w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.02]",
              single
                ? compact
                  ? "max-h-[220px]"
                  : "max-h-[300px]"
                : shown.length === 3 && i === 0
                  ? "h-full"
                  : compact
                    ? "h-[100px]"
                    : "h-[130px]",
            )}
          />
          {i === 3 && images.length > 4 && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[18px] font-semibold text-white">
              +{images.length - 4}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/**
 * A feed post embedded in a chat message, so a shared post reads as the
 * author's post rather than as text the sharer wrote.
 */
export function SharedPostCard({
  postId,
  sharer,
  mine,
  meId,
  compact,
  pending,
  onOpenFile,
  onOpenPerson,
}: {
  postId: string;
  /** Who shared it; omit for a card under a message that only pasted the link. */
  sharer?: { id: string; name: string } | null;
  mine: boolean;
  meId: string;
  compact: boolean;
  pending?: boolean;
  onOpenFile: (files: ChatAttachmentDTO[], index: number) => void;
  /** Open a DM with someone (mentions and the author's name). */
  onOpenPerson?: (userId: string) => void;
}) {
  const router = useRouter();
  const loaded = useSharedPost(postId);
  const href = feedPostHref(postId);
  const open = () => router.push(href);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open();
    }
  };

  const shell =
    "w-full overflow-hidden rounded-[18px] border border-[#ECEEF2] bg-white text-left dark:border-white/[0.06] dark:bg-[#1A1C22]";

  return (
    <div
      className={cn(
        "flex max-w-full flex-col gap-1",
        compact ? "w-[264px]" : "w-[380px]",
        mine ? "items-end" : "items-start",
        pending && "opacity-70",
      )}
    >
      {sharer && (
        <span className="flex items-center gap-1 px-1 text-[10.5px] font-medium text-[#B55E27] dark:text-[#E29763]">
          <Share2 className="h-3 w-3" />
          {sharer.id === meId ? "You shared a post" : `Shared by ${sharer.name}`}
        </span>
      )}

      {loaded.state === "loading" ? (
        <div className={cn(shell, "p-3.5")} aria-busy="true" aria-label="Loading post">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-[#EEF0F4] dark:bg-white/[0.06]" />
            <span className="flex flex-1 flex-col gap-1.5">
              <span className="h-2.5 w-1/2 animate-pulse rounded bg-[#EEF0F4] dark:bg-white/[0.06]" />
              <span className="h-2 w-1/3 animate-pulse rounded bg-[#EEF0F4] dark:bg-white/[0.06]" />
            </span>
          </div>
          <span className="mt-3 block h-2.5 w-full animate-pulse rounded bg-[#EEF0F4] dark:bg-white/[0.06]" />
          <span className="mt-1.5 block h-2.5 w-4/5 animate-pulse rounded bg-[#EEF0F4] dark:bg-white/[0.06]" />
        </div>
      ) : loaded.state !== "ready" ? (
        <div
          className={cn(
            shell,
            "flex items-center gap-2.5 border-dashed px-3.5 py-3 text-[12.5px] text-[#6B7280] dark:border-white/[0.1] dark:text-[#9AA1AD]",
          )}
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
          <span>
            {loaded.state === "missing"
              ? "This post is no longer available."
              : "Couldn't load this post right now."}
          </span>
        </div>
      ) : (
        <div
          role="link"
          tabIndex={0}
          aria-label={`Post by ${loaded.post.author.name}. Open in feed`}
          onClick={open}
          onKeyDown={onKeyDown}
          className={cn(
            shell,
            "group/post cursor-pointer transition-[border-color,box-shadow] hover:border-[#B55E27]/40 hover:shadow-[0_2px_12px_-4px_rgba(181,94,39,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/50 dark:hover:border-[#E29763]/35 dark:focus-visible:ring-[#E29763]/50",
          )}
        >
          <div className="flex items-center gap-2.5 px-3.5 pb-2 pt-3">
            <UserAvatar
              name={loaded.post.author.name}
              avatarUrl={loaded.post.author.avatarUrl}
              seed={loaded.post.author.id}
              size="lg"
              className="h-9 w-9"
            />
            <div className="min-w-0 flex-1">
              {onOpenPerson && loaded.post.author.id !== meId ? (
                <button
                  type="button"
                  title={`Message ${loaded.post.author.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenPerson(loaded.post.author.id);
                  }}
                  onKeyDown={(e) => e.stopPropagation()}
                  className="block max-w-full truncate text-left text-[13px] font-semibold text-[#20232B] underline-offset-2 hover:text-[#B55E27] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/50 dark:text-[#F4F6FA] dark:hover:text-[#E29763]"
                >
                  {loaded.post.author.name}
                </button>
              ) : (
                <p className="truncate text-[13px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                  {loaded.post.author.name}
                </p>
              )}
              <p
                className="truncate text-[11.5px] text-[#8B919E]"
                title={new Date(loaded.post.createdAt).toLocaleString()}
              >
                {loaded.post.author.designation ? `${loaded.post.author.designation} · ` : ""}
                {formatRelativeTime(loaded.post.createdAt)}
                {loaded.post.edited && " · Edited"}
              </p>
            </div>
          </div>

          {loaded.post.content.trim() && (
            <div className="px-3.5 pb-3">
              <PostBody content={loaded.post.content} meId={meId} onOpenPerson={onOpenPerson} />
            </div>
          )}

          <PostImages uploads={loaded.post.uploads} compact={compact} onOpenFile={onOpenFile} />

          <div className="flex items-center justify-between border-t border-[#ECEEF2] px-3.5 py-2 text-[11.5px] dark:border-white/[0.06]">
            <span className="text-[#8B919E]">Social feed</span>
            <Link
              href={href}
              onClick={(e) => e.stopPropagation()}
              tabIndex={-1}
              className="flex items-center gap-1 font-semibold text-[#B55E27] dark:text-[#E29763]"
            >
              View post
              <ArrowRight className="h-3 w-3 transition-transform group-hover/post:translate-x-0.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
