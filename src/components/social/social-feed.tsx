"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Portal as TooltipPortal } from "@radix-ui/react-tooltip";
import {
  AtSign,
  Plus,
  ArrowLeft,
  ImagePlus,
  MessageCircle,
  Share2,
  Trash2,
  X,
  Loader2,
  Globe2,
  Pencil,
  Copy,
  Users,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { postShareContent } from "@/components/chat/chat-utils";
import { useChat } from "@/components/chat/chat-provider";
import { FileViewer } from "@/components/chat/file-viewer";
import { FeedSidebar, type FeedSidebarData } from "@/components/social/feed-sidebar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { formatRelativeTime, cn } from "@/lib/utils";
import {
  getSocialPosts,
  publishSocialPost,
  editSocialPost,
  deleteSocialPost,
  reactToSocialPost,
  getSocialComments,
  commentOnSocialPost,
  deleteSocialComment,
} from "@/actions/social";
import type { ChatConversationDTO } from "@/lib/chat/types";

type FeedPage = Awaited<ReturnType<typeof getSocialPosts>>;
type Post = FeedPage["posts"][number];
type Person = { id: string; name: string; avatarUrl: string | null };
type Me = Person & { role: string };
type Upload = { id: string; fileName: string; mimeType: string };
const categories = [
  { id: "ALL", label: "Everything" },
  { id: "UPDATE", label: "Work updates" },
  { id: "MEME", label: "Memes" },
  { id: "MOMENT", label: "Life at work" },
];
const reactions = [
  { emoji: "👍", label: "Like" },
  { emoji: "❤️", label: "Love" },
  { emoji: "😂", label: "Haha" },
  { emoji: "🎉", label: "Celebrate" },
  { emoji: "🔥", label: "Fire" },
  { emoji: "👏", label: "Applause" },
];

function PostText({ content }: { content: string }) {
  const { me, openDirect, setBubbleConversationId, setBubbleOpen } = useChat();
  // A mention opens a direct chat with that person in the floating chat bubble.
  async function openPerson(userId: string) {
    const dm = await openDirect(userId);
    if (!dm) return;
    setBubbleConversationId(dm.id);
    setBubbleOpen(true);
  }
  return (
    <p className="whitespace-pre-wrap break-words text-sm leading-7">
      {content
        .split(/(@\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s]+)/g)
        .map((part, i) => {
          const mention = part.match(/^@\[([^\]]+)\]\(([^)]+)\)$/);
          if (mention && mention[2] === me.id)
            return (
              <span key={i} className="font-semibold text-primary">
                @{mention[1]}
              </span>
            );
          if (mention)
            return (
              <button
                key={i}
                type="button"
                title={`Message ${mention[1]}`}
                onClick={() => void openPerson(mention[2])}
                className="rounded-sm font-semibold text-primary underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                @{mention[1]}
              </button>
            );
          if (/^https?:\/\//.test(part))
            return (
              <a
                key={i}
                href={part}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-4"
              >
                {part}
              </a>
            );
          return part;
        })}
    </p>
  );
}

function displayMentions(content: string) {
  return content.replace(/@\[([^\]]+)\]\([^)]+\)/g, "@$1");
}

function encodeMentions(text: string, source: string) {
  const mentions = [...source.matchAll(/@\[([^\]]+)\]\([^)]+\)/g)].sort(
    (first, second) => second[1].length - first[1].length,
  );
  const tokens = new Map(mentions.map((match) => [match[1], match[0]]));
  if (!tokens.size) return text;
  const names = [...tokens.keys()].map((name) =>
    name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  const pattern = new RegExp(`@(${names.join("|")})(?=\\s|$|[.,!?])`, "g");
  return text.replace(pattern, (_match, name: string) => tokens.get(name)!);
}

function MentionInput({
  value,
  onChange,
  users,
  label,
  maxLength = 5000,
}: {
  value: string;
  onChange: (value: string) => void;
  users: Person[];
  label: string;
  maxLength?: number;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const caret = useRef(0);
  const start = useRef<number | null>(null);
  const displayValue = displayMentions(value);
  function select(person: Person) {
    const position = field.current?.selectionStart ?? displayValue.length;
    const from = start.current ?? position;
    const label = `@${person.name} `;
    const text =
      displayValue.slice(0, from) + label + displayValue.slice(position);
    onChange(encodeMentions(text, `@[${person.name}](${person.id}) ${value}`));
    setOpen(false);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(
        from + label.length,
        from + label.length,
      );
    });
  }
  return (
    <div className="relative">
      <Textarea
        ref={field}
        value={displayValue}
        aria-label={label}
        placeholder={label}
        maxLength={maxLength}
        className="min-h-[100px] resize-y bg-background/40 placeholder:text-muted-foreground"
        onChange={(event) => {
          const text = event.target.value;
          const position = event.target.selectionStart;
          onChange(encodeMentions(text, value));
          caret.current = position;
          const match = text
            .slice(0, position)
            .match(/(?:^|\s)@([^@\s\[\]]*)$/);
          setOpen(!!match);
          start.current = match ? position - match[1].length - 1 : null;
          setQuery(match?.[1] ?? "");
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      />
      <div className="mt-2 flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            caret.current =
              field.current?.selectionStart ?? displayValue.length;
            start.current = null;
            setQuery("");
            setOpen(!open);
          }}
        >
          <AtSign className="mr-1.5 h-4 w-4" />
          Mention
        </Button>
        <span className="text-xs text-muted-foreground">
          {displayValue.length.toLocaleString()} / {maxLength.toLocaleString()}
        </span>
      </div>
      {open && (
        <div className="relative z-20 mt-2 max-h-48 overflow-y-auto rounded-xl border bg-popover p-2 shadow-md">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Find a teammate to mention"
            placeholder="Find a teammate…"
            className="mb-2"
          />
          {users
            .filter((person) =>
              person.name.toLowerCase().includes(query.toLowerCase()),
            )
            .slice(0, 30)
            .map((person) => (
              <button
                key={person.id}
                type="button"
                className="flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => {
                  if (start.current === null)
                    field.current?.setSelectionRange(
                      caret.current,
                      caret.current,
                    );
                  select(person);
                }}
              >
                <UserAvatar name={person.name} avatarUrl={person.avatarUrl} />
                {person.name}
              </button>
            ))}
          {!users.some((person) =>
            person.name.toLowerCase().includes(query.toLowerCase()),
          ) && (
            <p className="p-2 text-sm text-muted-foreground">
              No teammates found.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

async function requestJson(url: string, body?: unknown) {
  const response = await fetch(
    url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : undefined,
  );
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

export function SocialFeed({
  initial,
  users,
  me,
  postId,
  sidebar,
}: {
  initial: FeedPage;
  users: Person[];
  me: Me;
  postId?: string;
  sidebar: FeedSidebarData;
}) {
  const [page, setPage] = useState(initial);
  const [category, setCategory] = useState("ALL");
  const [content, setContent] = useState("");
  const [postCategory, setPostCategory] = useState("UPDATE");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [sharePost, setSharePost] = useState<Post | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const requestVersion = useRef(0);

  async function load(nextCategory: string, more = false) {
    const version = ++requestVersion.current;
    setLoading(true);
    setCategory(nextCategory);
    try {
      const result = await getSocialPosts({
        category: nextCategory,
        postId,
        cursor: more ? page.posts.at(-1)?.id : undefined,
      });
      if (version === requestVersion.current)
        setPage((previous) => ({
          ...result,
          posts: more
            ? [
                ...previous.posts,
                ...result.posts.filter(
                  (post) => !previous.posts.some((old) => old.id === post.id),
                ),
              ]
            : result.posts,
        }));
    } catch {
      toast.error("Could not load the feed. Please try again.");
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }
  async function refreshPost(id: string) {
    const result = await getSocialPosts({ postId: id });
    setPage((previous) => ({
      ...previous,
      posts: previous.posts.map((post) =>
        post.id === id ? (result.posts[0] ?? post) : post,
      ),
    }));
  }
  async function upload(files: FileList | null) {
    if (!files) return;
    if (uploads.length + files.length > 4) {
      toast.error("Add up to four photos per post.");
      return;
    }
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (file.size > 10 * 1024 * 1024) {
          toast.error(`${file.name} exceeds 10 MB.`);
          continue;
        }
        const form = new FormData();
        form.set("file", file);
        const response = await fetch("/api/social/uploads", {
          method: "POST",
          body: form,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setUploads((previous) => [...previous, result]);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Upload failed. Try again.",
      );
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function publish() {
    setBusy(true);
    try {
      const result = await publishSocialPost({
        content,
        category: postCategory,
        uploadIds: uploads.map((upload) => upload.id),
      });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setContent("");
      setUploads([]);
      setCreateOpen(false);
      toast.success("Your post is live for everyone in the workspace.");
      await load("ALL");
    } catch {
      toast.error("Could not publish. Your draft is still here.");
    } finally {
      setBusy(false);
    }
  }
  return (
    // The feed fills the space beside a sticky sidebar pinned to the right on
    // wide screens, filling the content area; one column below lg.
    <div className="grid w-full gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
    <div className="w-full min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            Social feed
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
            Public to your workspace
          </p>
        </div>
        {!postId && (
          <Button onClick={() => setCreateOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create post
          </Button>
        )}
      </header>
      <div className="w-full">
        <main className="min-w-0 space-y-4">
          {postId && (
            <Link
              href="/feed"
              className="inline-flex text-sm font-medium text-primary hover:underline"
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Back to the feed
            </Link>
          )}
          {!postId && (
            <div
              className="flex gap-1 overflow-x-auto border-b pb-2"
              aria-label="Filter posts"
            >
              {categories.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={category === item.id}
                  onClick={() => void load(item.id)}
                  className={cn(
                    "shrink-0 rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
                    category === item.id
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          <div aria-busy={loading} className="space-y-5">
            {loading && (
              <p
                role="status"
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading posts…
              </p>
            )}
            {!page.posts.length && !loading && (
              <div className="rounded-2xl border bg-card px-6 py-14 text-center">
                <MessageCircle className="mx-auto mb-4 h-8 w-8 text-primary" />
                <h2 className="text-lg font-semibold">
                  {postId
                    ? "This post is unavailable"
                    : "Start the conversation"}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {postId
                    ? "It may have been removed by its author."
                    : "Share what you shipped, a small win, or something that made you laugh."}
                </p>
              </div>
            )}
            {page.posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                me={me}
                users={users}
                refresh={() => refreshPost(post.id)}
                onShare={() => setSharePost(post)}
                onDelete={() => setDeleteId(post.id)}
              />
            ))}
          </div>
          {page.hasMore && (
            <Button
              variant="outline"
              className="w-full"
              disabled={loading}
              onClick={() => void load(category, true)}
            >
              Load more posts
            </Button>
          )}
        </main>
      </div>
    </div>
      <aside className="hidden lg:block" aria-label="Feed sidebar">
        <div className="sticky top-6">
          <FeedSidebar
            me={me}
            users={users}
            data={sidebar}
            onCreate={() => setCreateOpen(true)}
            onCreateWithPhoto={() => {
              setCreateOpen(true);
              // The file input lives in the dialog, so wait for it to mount.
              setTimeout(() => fileInput.current?.click(), 150);
            }}
          />
        </div>
      </aside>
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!busy && !uploading) setCreateOpen(open);
        }}
      >
        <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-2xl overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Create a post</DialogTitle>
            <DialogDescription>
              Visible to everyone in your workspace.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-3">
            <UserAvatar name={me.name} avatarUrl={me.avatarUrl} size="lg" />
            <div>
              <p className="text-sm font-semibold">{me.name}</p>
            </div>
          </div>
          <fieldset disabled={busy}>
            <MentionInput
              value={content}
              onChange={setContent}
              users={users}
              label="What would you like to share?"
            />
            {!!uploads.length && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {uploads.map((upload) => (
                  <div
                    key={upload.id}
                    className="relative overflow-hidden rounded-xl bg-muted"
                  >
                    <img
                      src={`/api/social/uploads/${upload.id}`}
                      alt={upload.fileName}
                      className="h-40 w-full object-contain"
                    />
                    <Button
                      size="icon"
                      variant="secondary"
                      className="absolute right-2 top-2 h-7 w-7"
                      aria-label={`Remove ${upload.fileName}`}
                      onClick={() =>
                        setUploads((previous) =>
                          previous.filter((item) => item.id !== upload.id),
                        )
                      }
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="sr-only"
                  aria-label="Upload photos or GIFs"
                  onChange={(event) => void upload(event.target.files)}
                  disabled={uploading || uploads.length >= 4}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={uploading || uploads.length >= 4}
                  onClick={() => fileInput.current?.click()}
                >
                  {uploading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="mr-2 h-4 w-4" />
                  )}
                  Photo / GIF
                </Button>
                <select
                  aria-label="Post category"
                  value={postCategory}
                  onChange={(event) => setPostCategory(event.target.value)}
                  className="h-9 max-w-full rounded-lg border bg-background px-2 text-xs"
                >
                  {categories.slice(1).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                disabled={
                  busy || uploading || (!content.trim() && !uploads.length)
                }
                onClick={() => void publish()}
              >
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Publish
              </Button>
            </div>
          </fieldset>
        </DialogContent>
      </Dialog>
      <ShareDialog
        post={sharePost}
        onClose={() => setSharePost(null)}
        users={users}
        me={me}
      />
      <Dialog
        open={!!deleteId}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this post?</DialogTitle>
            <DialogDescription>
              Its comments and reactions will also be removed.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteId(null)}>
              Keep post
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                if (!deleteId) return;
                setBusy(true);
                try {
                  await deleteSocialPost(deleteId);
                  setPage((previous) => ({
                    ...previous,
                    posts: previous.posts.filter(
                      (post) => post.id !== deleteId,
                    ),
                  }));
                  setDeleteId(null);
                  toast.success("Post deleted.");
                } catch {
                  toast.error("Could not delete this post.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete post
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** "😂❤️ You, Alex and 2 others", opening the full list of who reacted with what. */
function ReactorsSummary({
  reactions: list,
  meId,
}: {
  reactions: Post["reactions"];
  meId: string;
}) {
  // Most-used emojis first, as Facebook does.
  const emojis = Object.entries(
    list.reduce<Record<string, number>>((acc, r) => {
      acc[r.emoji] = (acc[r.emoji] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .map(([emoji]) => emoji);
  // You first, then everyone else.
  const ordered = [...list].sort(
    (a, b) => Number(b.userId === meId) - Number(a.userId === meId),
  );
  const names = ordered.map((r) => (r.userId === meId ? "You" : r.user.name));
  const label =
    names.length <= 2
      ? names.join(" and ")
      : `${names.slice(0, 2).join(", ")} and ${names.length - 2} other${names.length - 2 === 1 ? "" : "s"}`;
  const labelFor = (emoji: string) => reactions.find((r) => r.emoji === emoji)?.label ?? "";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex min-h-9 min-w-0 max-w-full items-center gap-1.5 rounded-md text-left hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={`See who reacted: ${label}`}
        >
          <span className="flex shrink-0 -space-x-0.5 text-sm" aria-hidden="true">
            {emojis.slice(0, 3).map((emoji) => (
              <span key={emoji}>{emoji}</span>
            ))}
          </span>
          <span className="truncate">{label}</span>
          <span className="shrink-0 underline underline-offset-4">
            View {list.length} reaction{list.length === 1 ? "" : "s"}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="People who reacted"
        collisionPadding={16}
        className="w-80 max-w-[calc(100vw-2rem)] p-2"
      >
        <p className="px-2 pb-1.5 pt-1 text-xs font-semibold text-muted-foreground">
          {list.length} reaction{list.length === 1 ? "" : "s"}
        </p>
        <ul className="max-h-[min(16rem,50dvh)] space-y-0.5 overflow-y-auto overscroll-contain">
          {ordered.map((r) => (
            <li key={r.userId} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
              <UserAvatar name={r.user.name} avatarUrl={r.user.avatarUrl} seed={r.userId} className="h-7 w-7 shrink-0" />
              <span className="min-w-0 flex-1 break-words text-sm">
                {r.userId === meId ? `${r.user.name} (you)` : r.user.name}
              </span>
              <span className="shrink-0 text-base" role="img" aria-label={labelFor(r.emoji) || r.emoji}>
                {r.emoji}
              </span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function PostCard({
  post,
  me,
  users,
  refresh,
  onShare,
  onDelete,
}: {
  post: Post;
  me: Me;
  users: Person[];
  refresh: () => Promise<void>;
  onShare: () => void;
  onDelete: () => void;
}) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  // Index of the photo open in the in-app viewer, or null when closed.
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.content);
  const ownReaction = post.reactions.find(
    (reaction) => reaction.userId === me.id,
  )?.emoji;
  async function react(emoji: string) {
    setBusy(true);
    try {
      const result = await reactToSocialPost(
        post.id,
        ownReaction === emoji ? null : emoji,
      );
      if (result.error) toast.error(result.error);
      else await refresh();
    } catch {
      toast.error("Could not save your reaction.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article
      id={post.id}
      className="overflow-hidden rounded-2xl border bg-card"
    >
      <div className="p-4 md:p-5">
        <div className="mb-4 flex items-start gap-3">
          <UserAvatar
            name={post.author.name}
            avatarUrl={post.author.avatarUrl}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-semibold">
              {post.author.name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {post.author.designation || "Teammate"}
            </p>
            <Link
              href={`/feed?post=${post.id}`}
              className="mt-1 inline-block text-xs text-muted-foreground hover:underline"
              title={new Date(post.createdAt).toLocaleString()}
            >
              {formatRelativeTime(post.createdAt)}
              {post.updatedAt !== post.createdAt && " · Edited"}
            </Link>
          </div>
          <div className="flex items-center gap-1">
            {me.id === post.authorId && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Edit post"
                onClick={() => {
                  setDraft(post.content);
                  setEditing(!editing);
                }}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
            {(me.id === post.authorId || me.role === "ADMIN") && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground"
                aria-label="Delete post"
                onClick={onDelete}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
        <p className="mb-2 text-xs font-medium text-primary">
          {categories.find((item) => item.id === post.category)?.label}
        </p>
        {editing ? (
          <div>
            <MentionInput
              value={draft}
              onChange={setDraft}
              users={users}
              label="Edit your post"
            />
            <div className="mt-2 flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const result = await editSocialPost(post.id, draft);
                    if (result.error) toast.error(result.error);
                    else {
                      setEditing(false);
                      await refresh();
                    }
                  } catch {
                    toast.error("Could not save changes.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Save changes
              </Button>
            </div>
          </div>
        ) : (
          <PostText content={post.content} />
        )}
      </div>
      {!!post.uploads.length && (
        <div
          className={cn(
            "grid gap-1 bg-muted",
            post.uploads.length > 1 && "grid-cols-2",
          )}
        >
          {post.uploads.map((upload, index) => (
            <button
              key={upload.id}
              type="button"
              onClick={() => setViewerIndex(index)}
              aria-label={`Open ${upload.fileName}`}
              className="block cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
            >
              <img
                src={`/api/social/uploads/${upload.id}`}
                alt={upload.fileName}
                loading="lazy"
                className={cn(
                  "w-full object-contain",
                  post.uploads.length === 1 ? "max-h-[560px]" : "h-52 sm:h-72",
                )}
              />
            </button>
          ))}
        </div>
      )}
      {viewerIndex !== null && (
        <FileViewer
          files={post.uploads.map((upload) => ({
            id: upload.id,
            fileName: upload.fileName,
            mimeType: upload.mimeType,
            fileSize: 0,
            url: `/api/social/uploads/${upload.id}`,
          }))}
          index={viewerIndex}
          onIndex={setViewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}
      <div className="px-4 py-3 md:px-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          {post.reactions.length ? (
            <ReactorsSummary reactions={post.reactions} meId={me.id} />
          ) : (
            <span>Be the first to react</span>
          )}
          <button
            type="button"
            onClick={() => setCommentsOpen(!commentsOpen)}
            className="hover:underline"
          >
            {post._count.comments} comments
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <div className="flex flex-wrap gap-1" aria-label="React to this post">
            {reactions.map(({ emoji, label }) => {
              const people = post.reactions.filter(
                (reaction) => reaction.emoji === emoji,
              );
              const reactorNames = people.map((person) => person.user.name).join(", ");
              return (
                <Tooltip key={emoji}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={
                        people.length
                          ? `${label}: ${people.length} reaction${people.length === 1 ? "" : "s"} by ${reactorNames}`
                          : label
                      }
                      aria-pressed={ownReaction === emoji}
                      onClick={() => void react(emoji)}
                      className={cn(
                        "min-h-9 min-w-9 rounded-lg px-2 text-lg transition-colors hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50",
                        ownReaction === emoji && "bg-accent ring-1 ring-primary",
                      )}
                    >
                      <span>{emoji}</span>
                      {people.length > 0 && (
                        <span className="ml-1 text-xs">{people.length}</span>
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipPortal>
                    <TooltipContent className="max-w-[min(20rem,calc(100vw-2rem))] break-words">
                      <p className="font-semibold">{label}</p>
                      {people.length > 0 && <p>{reactorNames}</p>}
                    </TooltipContent>
                  </TooltipPortal>
                </Tooltip>
              );
            })}
          </div>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={commentsOpen}
              onClick={() => setCommentsOpen(!commentsOpen)}
            >
              <MessageCircle className="mr-1.5 h-4 w-4" />
              Comment
            </Button>
            <Button variant="ghost" size="sm" onClick={onShare}>
              <Share2 className="mr-1.5 h-4 w-4" />
              Share
            </Button>
          </div>
        </div>
      </div>
      {commentsOpen && (
        <Comments postId={post.id} me={me} users={users} onChange={refresh} />
      )}
    </article>
  );
}

function Comments({
  postId,
  me,
  users,
  onChange,
}: {
  postId: string;
  me: Me;
  users: Person[];
  onChange: () => Promise<void>;
}) {
  const [page, setPage] = useState<
    Awaited<ReturnType<typeof getSocialComments>>
  >({ comments: [], hasMore: false });
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  async function load(more = false) {
    setLoading(true);
    setError(false);
    try {
      const result = await getSocialComments(
        postId,
        more ? page.comments.at(-1)?.id : undefined,
      );
      setPage((previous) => ({
        ...result,
        comments: more
          ? [...previous.comments, ...result.comments]
          : result.comments,
      }));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [postId]);
  return (
    <section
      className="space-y-4 border-t bg-background/30 p-4 md:p-5"
      aria-label="Comments"
    >
      {page.comments.map((comment) => (
        <div key={comment.id} className="flex gap-2">
          <UserAvatar
            name={comment.author.name}
            avatarUrl={comment.author.avatarUrl}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold">
                {comment.author.name}
                <span className="ml-2 font-normal text-muted-foreground">
                  {formatRelativeTime(comment.createdAt)}
                </span>
              </p>
              {(comment.authorId === me.id || me.role === "ADMIN") && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  disabled={busy}
                  aria-label="Delete comment"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await deleteSocialComment(comment.id);
                      setPage((previous) => ({
                        ...previous,
                        comments: previous.comments.filter(
                          (item) => item.id !== comment.id,
                        ),
                      }));
                      await onChange();
                    } catch {
                      toast.error("Could not delete comment.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              )}
            </div>
            <PostText content={comment.content} />
          </div>
        </div>
      ))}
      {loading && (
        <p role="status" className="text-xs text-muted-foreground">
          Loading comments…
        </p>
      )}
      {error && (
        <Button variant="outline" size="sm" onClick={() => void load()}>
          Retry loading comments
        </Button>
      )}
      {page.hasMore && (
        <Button
          variant="ghost"
          size="sm"
          disabled={loading}
          onClick={() => void load(true)}
        >
          Load more comments
        </Button>
      )}
      {!loading && !error && !page.comments.length && (
        <p className="text-sm text-muted-foreground">
          Leave the first comment.
        </p>
      )}
      <fieldset disabled={busy}>
        <MentionInput
          value={content}
          onChange={setContent}
          users={users}
          label="Write a comment…"
          maxLength={2000}
        />
        <div className="mt-2 flex justify-end">
          <Button
            size="sm"
            disabled={busy || !content.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                const result = await commentOnSocialPost(postId, content);
                if (result.error) toast.error(result.error);
                else {
                  setContent("");
                  toast.success("Comment added.");
                  await load();
                  await onChange();
                }
              } catch {
                toast.error("Could not add your comment. Try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Post comment
          </Button>
        </div>
      </fieldset>
    </section>
  );
}

function ShareDialog({
  post,
  onClose,
  users,
  me,
}: {
  post: Post | null;
  onClose: () => void;
  users: Person[];
  me: Me;
}) {
  const [conversations, setConversations] = useState<ChatConversationDTO[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  async function load() {
    setLoading(true);
    setError(false);
    try {
      const result = await requestJson("/api/chat/conversations");
      setConversations(result.data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (post) {
      setQuery("");
      void load();
    }
  }, [post?.id]);
  function url() {
    return `${window.location.origin}/feed?post=${post!.id}`;
  }
  async function send(target: string, direct: boolean) {
    if (!post) return;
    setBusy(target);
    try {
      const conversationId = direct
        ? (
            await requestJson("/api/chat/conversations", {
              type: "DIRECT",
              userId: target,
            })
          ).data.id
        : target;
      // Chat renders this token as an embedded card of the post itself.
      await requestJson(`/api/chat/conversations/${conversationId}/messages`, {
        content: postShareContent(post.id),
      });
      toast.success("Post shared in chat.");
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not share this post.",
      );
    } finally {
      setBusy(null);
    }
  }
  const filteredGroups = conversations.filter(
    (item) =>
      item.type === "GROUP" &&
      (item.name || "").toLowerCase().includes(query.toLowerCase()),
  );
  const filteredUsers = users.filter(
    (person) =>
      person.id !== me.id &&
      person.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Dialog
      open={!!post}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Share this post</DialogTitle>
          <DialogDescription>
            Send it to a group or teammate, or copy its workspace link.
          </DialogDescription>
        </DialogHeader>
        <Button
          variant="outline"
          className="justify-start"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url());
              toast.success("Link copied.");
            } catch {
              toast.error(
                "Could not copy. Open the post and copy the address.",
              );
            }
          }}
        >
          <Copy className="mr-2 h-4 w-4" />
          Copy link
        </Button>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a group or teammate…"
          aria-label="Find share recipient"
        />
        <div className="max-h-[45vh] space-y-4 overflow-y-auto">
          <section>
            <h3 className="mb-2 text-xs font-semibold text-muted-foreground">
              Your groups
            </h3>
            {loading && (
              <p role="status" className="text-sm text-muted-foreground">
                Loading groups…
              </p>
            )}
            {error && (
              <Button variant="ghost" onClick={() => void load()}>
                Retry loading groups
              </Button>
            )}
            {!loading && !error && !filteredGroups.length && (
              <p className="text-sm text-muted-foreground">No groups found.</p>
            )}
            {filteredGroups.map((group) => (
              <button
                key={group.id}
                disabled={!!busy}
                type="button"
                onClick={() => void send(group.id, false)}
                className="flex w-full items-center gap-3 rounded-lg p-3 text-left text-sm hover:bg-accent disabled:opacity-50"
              >
                <Users className="h-5 w-5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 truncate">{group.name}</span>
                {busy === group.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            ))}
          </section>
          <section>
            <h3 className="mb-2 text-xs font-semibold text-muted-foreground">
              Teammates
            </h3>
            {!filteredUsers.length && (
              <p className="text-sm text-muted-foreground">
                No teammates found.
              </p>
            )}
            {filteredUsers.map((person) => (
              <button
                key={person.id}
                disabled={!!busy}
                type="button"
                onClick={() => void send(person.id, true)}
                className="flex w-full items-center gap-3 rounded-lg p-3 text-left text-sm hover:bg-accent disabled:opacity-50"
              >
                <UserAvatar
                  name={person.name}
                  avatarUrl={person.avatarUrl}
                  size="md"
                />
                <span className="min-w-0 flex-1 truncate">{person.name}</span>
                {busy === person.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            ))}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
