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
  CornerDownRight,
  ExternalLink,
  Users,
  Send,
  SmilePlus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CommentPopCulturePicker } from "@/components/tasks/comment-pop-culture";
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
  reactToSocialComment,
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

interface LinkPreviewData {
  url: string;
  title: string;
  description: string;
  image: string | null;
  favicon: string | null;
  siteName: string;
  isImage?: boolean;
}

const linkPreviewCache = new Map<string, LinkPreviewData>();

function cleanExtractedUrl(raw: string): string {
  return raw.replace(/[.,!?;:)\]]+$/, "");
}

function isExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "taskquay.com" || host === "localhost") return false;
    if (typeof window !== "undefined") {
      const currentHost = window.location.hostname
        .toLowerCase()
        .replace(/^www\./, "");
      if (host === currentHost) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractExternalUrls(content: string): string[] {
  const matches = content.match(/https?:\/\/[^\s]+/g) || [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of matches) {
    const cleaned = cleanExtractedUrl(raw);
    if (cleaned && isExternalUrl(cleaned) && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
    }
  }
  return result;
}

function stripExternalUrlsFromContent(content: string, urls: string[]): string {
  if (!urls.length) return content;
  let next = content;
  for (const url of urls) {
    const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    next = next.replace(new RegExp(escaped, "g"), "");
  }
  return next
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function getHostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

function ExternalLinkPreviewCard({
  url,
  compact = false,
}: {
  url: string;
  compact?: boolean;
}) {
  const [data, setData] = useState<LinkPreviewData | null>(
    () => linkPreviewCache.get(url) ?? null
  );
  const [loading, setLoading] = useState(!linkPreviewCache.has(url));
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    const cached = linkPreviewCache.get(url);
    if (cached) {
      setData(cached);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    fetch(`/api/link-preview?url=${encodeURIComponent(url)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: LinkPreviewData | null) => {
        if (!alive) return;
        const fallback: LinkPreviewData = {
          url,
          title: getHostnameLabel(url),
          description: "",
          image: null,
          favicon: null,
          siteName: getHostnameLabel(url),
        };
        const resolved = json?.url ? json : fallback;
        linkPreviewCache.set(url, resolved);
        setData(resolved);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        const fallback: LinkPreviewData = {
          url,
          title: getHostnameLabel(url),
          description: "",
          image: null,
          favicon: null,
          siteName: getHostnameLabel(url),
        };
        linkPreviewCache.set(url, fallback);
        setData(fallback);
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [url]);

  const host = data?.siteName || getHostnameLabel(url);
  const showImage = !compact && Boolean(data?.image) && !imgFailed;

  if (loading && !data) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="block overflow-hidden border-y border-border/70 bg-muted/30 transition-colors hover:bg-muted/50"
      >
        {!compact && (
          <div className="aspect-[16/9] max-h-[360px] w-full animate-pulse bg-muted" />
        )}
        <div className="flex items-center gap-2 px-4 py-3">
          <div className="h-3.5 w-32 animate-pulse rounded bg-muted" />
        </div>
      </a>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group/linkcard block overflow-hidden border-y border-border/70 bg-muted/20 transition-colors hover:bg-muted/40"
    >
      {showImage && data?.image && (
        <div className="relative w-full overflow-hidden bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={data.image}
            alt={data.title || host}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="max-h-[420px] w-full object-cover transition-transform duration-300 group-hover/linkcard:scale-[1.01]"
          />
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            <ExternalLink className="h-3 w-3" />
            {host}
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {data?.favicon && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.favicon}
                alt=""
                className="h-3.5 w-3.5 rounded-sm object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            )}
            <span className="truncate">{host}</span>
          </div>
          {data?.title && (
            <p className="mt-0.5 line-clamp-2 text-sm font-semibold text-foreground group-hover/linkcard:text-primary transition-colors">
              {data.title}
            </p>
          )}
          {data?.description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {data.description}
            </p>
          )}
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/80 bg-background text-muted-foreground transition-colors group-hover/linkcard:border-primary/40 group-hover/linkcard:text-primary">
          <ExternalLink className="h-3.5 w-3.5" />
        </span>
      </div>
    </a>
  );
}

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
  const [dragActive, setDragActive] = useState(false);
  const dragDepthRef = useRef(0);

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
        <DialogContent
          className={cn(
            "max-h-[85dvh] w-[calc(100vw-2rem)] max-w-2xl overflow-y-auto p-4 sm:p-6 transition-all",
            dragActive &&
              "ring-2 ring-dashed ring-[#B55E27] dark:ring-[#E29763]"
          )}
          onDragEnter={(event) => {
            if (!event.dataTransfer?.types?.includes("Files")) return;
            event.preventDefault();
            dragDepthRef.current += 1;
            setDragActive(true);
          }}
          onDragOver={(event) => {
            if (!event.dataTransfer?.types?.includes("Files")) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
            if (dragDepthRef.current === 0) setDragActive(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            dragDepthRef.current = 0;
            setDragActive(false);
            if (
              !uploading &&
              uploads.length < 4 &&
              event.dataTransfer?.files?.length
            ) {
              void upload(event.dataTransfer.files);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Create a post</DialogTitle>
            <DialogDescription>
              Visible to everyone in your workspace. Drag &amp; drop photos or
              GIFs anywhere here.
            </DialogDescription>
          </DialogHeader>
          {dragActive && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#B55E27] bg-[#FBF2EC]/70 py-3 text-xs font-medium text-[#9E4F1E] dark:border-[#E29763] dark:bg-[#E29763]/15 dark:text-[#F0B489]">
              <ImagePlus className="h-4 w-4" />
              Drop photos or GIFs to attach (up to 4)
            </div>
          )}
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
          className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full py-0.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={`See who reacted: ${label}`}
        >
          <span className="flex shrink-0 -space-x-1 text-[13px]" aria-hidden="true">
            {emojis.slice(0, 3).map((emoji) => (
              <span
                key={emoji}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-card ring-1 ring-border/70"
              >
                {emoji}
              </span>
            ))}
          </span>
          <span className="truncate">{label}</span>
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
  const [reactOpen, setReactOpen] = useState(false);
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
          (() => {
            const externalUrls = extractExternalUrls(post.content);
            const cleanedPostText = stripExternalUrlsFromContent(
              post.content,
              externalUrls
            );
            return cleanedPostText ? <PostText content={cleanedPostText} /> : null;
          })()
        )}
      </div>
      {(() => {
        const externalUrls = extractExternalUrls(post.content);
        const primaryExternalUrl = externalUrls[0] ?? null;
        return (
          <>
            {!!post.uploads.length && (
              <div
                className={cn(
                  "grid gap-1 bg-muted",
                  post.uploads.length > 1 && "grid-cols-2",
                )}
              >
                {post.uploads.map((upload, index) =>
                  primaryExternalUrl ? (
                    <a
                      key={upload.id}
                      href={primaryExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open external link (${getHostnameLabel(primaryExternalUrl)})`}
                      className="group/imglink relative block overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/social/uploads/${upload.id}`}
                        alt={upload.fileName}
                        loading="lazy"
                        className={cn(
                          "w-full object-contain transition-transform duration-300 group-hover/imglink:scale-[1.01]",
                          post.uploads.length === 1
                            ? "max-h-[560px]"
                            : "h-52 sm:h-72",
                        )}
                      />
                      <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                        <ExternalLink className="h-3 w-3" />
                        {getHostnameLabel(primaryExternalUrl)}
                      </span>
                    </a>
                  ) : (
                    <button
                      key={upload.id}
                      type="button"
                      onClick={() => setViewerIndex(index)}
                      aria-label={`Open ${upload.fileName}`}
                      className="block cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/social/uploads/${upload.id}`}
                        alt={upload.fileName}
                        loading="lazy"
                        className={cn(
                          "w-full object-contain",
                          post.uploads.length === 1
                            ? "max-h-[560px]"
                            : "h-52 sm:h-72",
                        )}
                      />
                    </button>
                  ),
                )}
              </div>
            )}
            {externalUrls.length > 0 && (
              <div className="space-y-1">
                {externalUrls.map((extUrl, idx) => (
                  <ExternalLinkPreviewCard
                    key={extUrl}
                    url={extUrl}
                    compact={post.uploads.length > 0 || idx > 0}
                  />
                ))}
              </div>
            )}
          </>
        );
      })()}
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
      {/* Clean Post Footer & Action Bar */}
      <div className="px-4 py-3 md:px-5 space-y-2.5">
        {(post.reactions.length > 0 || post._count.comments > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            {post.reactions.length > 0 ? (
              <ReactorsSummary reactions={post.reactions} meId={me.id} />
            ) : (
              <span />
            )}
            {post._count.comments > 0 && (
              <button
                type="button"
                onClick={() => setCommentsOpen(!commentsOpen)}
                className="text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                {post._count.comments}{" "}
                {post._count.comments === 1 ? "comment" : "comments"}
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
          {/* Active Reaction Pills + Compact Picker Trigger */}
          <div className="flex flex-wrap items-center gap-1.5" aria-label="React to this post">
            {reactions
              .filter(({ emoji }) =>
                post.reactions.some((r) => r.emoji === emoji),
              )
              .map(({ emoji, label }) => {
                const people = post.reactions.filter((r) => r.emoji === emoji);
                const reactorNames = people
                  .map((p) => (p.userId === me.id ? "You" : p.user.name))
                  .join(", ");
                const isMine = ownReaction === emoji;
                return (
                  <Tooltip key={emoji}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${label}: ${people.length} by ${reactorNames}`}
                        aria-pressed={isMine}
                        onClick={() => void react(emoji)}
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-all disabled:opacity-50",
                          isMine
                            ? "border-[#B55E27]/45 bg-[#FBF2EC] text-[#9E4F1E] dark:border-[#E29763]/40 dark:bg-[#E29763]/[0.15] dark:text-[#F0B489]"
                            : "border-border/70 bg-muted/40 text-foreground/80 hover:border-border hover:bg-muted dark:bg-white/[0.04] dark:hover:bg-white/[0.08]",
                        )}
                      >
                        <span className="text-[14px] leading-none">{emoji}</span>
                        <span className="tabular-nums">{people.length}</span>
                      </button>
                    </TooltipTrigger>
                    <TooltipPortal>
                      <TooltipContent className="max-w-[min(20rem,calc(100vw-2rem))] break-words">
                        <p className="font-semibold">{label}</p>
                        <p className="text-muted-foreground">{reactorNames}</p>
                      </TooltipContent>
                    </TooltipPortal>
                  </Tooltip>
                );
              })}

            <Popover open={reactOpen} onOpenChange={setReactOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  disabled={busy}
                  aria-label="Add reaction"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-transparent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border/70 hover:bg-muted/60 hover:text-foreground dark:hover:bg-white/[0.06]"
                >
                  <SmilePlus className="h-4 w-4" />
                  {post.reactions.length === 0 && <span>React</span>}
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                side="top"
                className="w-auto rounded-full border border-border/80 bg-popover/95 p-1.5 shadow-lg backdrop-blur-md"
              >
                <div className="flex items-center gap-0.5">
                  {reactions.map(({ emoji, label }) => {
                    const isMine = ownReaction === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        title={label}
                        aria-label={label}
                        disabled={busy}
                        onClick={() => {
                          setReactOpen(false);
                          void react(emoji);
                        }}
                        className={cn(
                          "flex h-9 w-9 items-center justify-center rounded-full text-lg transition-transform hover:scale-115 hover:bg-accent/70",
                          isMine &&
                            "bg-[#FBF2EC] ring-1 ring-[#B55E27]/50 dark:bg-[#E29763]/20 dark:ring-[#E29763]/50",
                        )}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "h-8 rounded-full px-3 text-xs",
                commentsOpen && "bg-muted/70 text-foreground dark:bg-white/[0.06]",
              )}
              aria-expanded={commentsOpen}
              onClick={() => setCommentsOpen(!commentsOpen)}
            >
              <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
              Comment
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 rounded-full px-3 text-xs"
              onClick={onShare}
            >
              <Share2 className="mr-1.5 h-3.5 w-3.5" />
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

type AttachedMedia = {
  kind: "gif" | "sticker";
  url: string;
  label: string;
};

function CommentBody({ content }: { content: string }) {
  const tokenRegex = /\[(gif|sticker):([^\]]+)\]/g;
  const media: AttachedMedia[] = [];

  const cleanedText = content
    .replace(tokenRegex, (_match, type: string, payload: string) => {
      const [rawUrl, rawLabel] = payload.split("|");
      const url = (rawUrl || "").trim();
      if (/^https?:\/\/.+/i.test(url)) {
        media.push({
          kind: type === "sticker" ? "sticker" : "gif",
          url,
          label: (rawLabel || (type === "sticker" ? "Sticker" : "GIF")).trim(),
        });
        return "";
      }
      return _match;
    })
    .trim();

  const stickers = media.filter((m) => m.kind === "sticker");
  const gifs = media.filter((m) => m.kind === "gif");

  return (
    <div className="space-y-2">
      {cleanedText && <PostText content={cleanedText} />}
      {stickers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {stickers.map((s, idx) => (
            <img
              key={`${s.url}-${idx}`}
              src={s.url}
              alt={s.label}
              title={s.label}
              loading="lazy"
              className="h-24 w-auto max-w-[140px] object-contain drop-shadow-sm"
            />
          ))}
        </div>
      )}
      {gifs.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-0.5">
          {gifs.map((g, idx) => (
            <div
              key={`${g.url}-${idx}`}
              className="relative overflow-hidden rounded-2xl border border-border/70 bg-black/20 max-w-[240px]"
            >
              <img
                src={g.url}
                alt={g.label}
                loading="lazy"
                className="max-h-44 w-full object-cover"
              />
              <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white backdrop-blur-sm">
                GIF
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CommentComposer({
  me,
  users,
  placeholder,
  submitLabel = "Post",
  compact = false,
  autoFocus = false,
  initialContent = "",
  replyingToName,
  onCancel,
  onSubmit,
}: {
  me: Me;
  users: Person[];
  placeholder: string;
  submitLabel?: string;
  compact?: boolean;
  autoFocus?: boolean;
  initialContent?: string;
  replyingToName?: string;
  onCancel?: () => void;
  onSubmit: (finalPayload: string) => Promise<boolean>;
}) {
  const [content, setContent] = useState(initialContent);
  const [attachedMedia, setAttachedMedia] = useState<AttachedMedia[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const caretRef = useRef(0);
  const mentionStartRef = useRef<number | null>(null);

  const displayValue = displayMentions(content);

  useEffect(() => {
    setContent(initialContent);
    if (autoFocus) {
      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (!el) return;
        el.focus();
        const len = displayMentions(initialContent).length;
        el.setSelectionRange(len, len);
      });
    }
  }, [autoFocus, initialContent]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, compact ? 110 : 140)}px`;
  }, [compact, displayValue]);

  function insertMention(person: Person) {
    const position = inputRef.current?.selectionStart ?? displayValue.length;
    const from = mentionStartRef.current ?? position;
    const inserted = `@${person.name} `;
    const nextDisplay =
      displayValue.slice(0, from) + inserted + displayValue.slice(position);
    setContent(
      encodeMentions(nextDisplay, `@[${person.name}](${person.id}) ${content}`),
    );
    setMentionOpen(false);
    mentionStartRef.current = null;
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(
        from + inserted.length,
        from + inserted.length,
      );
    });
  }

  function insertEmojiAtCaret(emoji: string) {
    const position = inputRef.current?.selectionStart ?? displayValue.length;
    const nextDisplay =
      displayValue.slice(0, position) + emoji + displayValue.slice(position);
    setContent(encodeMentions(nextDisplay, content));
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      const nextPos = position + emoji.length;
      inputRef.current?.setSelectionRange(nextPos, nextPos);
    });
  }

  function attachMedia(item: AttachedMedia) {
    setAttachedMedia((prev) => {
      if (prev.length >= 2) {
        toast.info("You can attach up to 2 GIFs or stickers per comment.");
        return prev;
      }
      return [...prev, item];
    });
  }

  async function handleSubmit() {
    const mediaTokens = attachedMedia
      .map(
        (m) =>
          `[${m.kind}:${m.url}|${m.label.replace(/[\[\]|]/g, "").slice(0, 60)}]`,
      )
      .join("\n");
    const finalPayload = [content.trim(), mediaTokens].filter(Boolean).join("\n");
    if (!finalPayload || busy) return;

    setBusy(true);
    try {
      const ok = await onSubmit(finalPayload);
      if (ok) {
        setContent("");
        setAttachedMedia([]);
        setMentionOpen(false);
      }
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = !busy && (Boolean(content.trim()) || attachedMedia.length > 0);
  const filteredMentionUsers = users
    .filter((p) => p.name.toLowerCase().includes(mentionQuery.toLowerCase()))
    .slice(0, 24);

  return (
    <fieldset
      disabled={busy}
      className={cn("flex items-start gap-2.5", compact ? "pt-1" : "pt-0.5")}
    >
      <UserAvatar
        name={me.name}
        avatarUrl={me.avatarUrl}
        size={compact ? "xs" : "sm"}
        className={cn("shrink-0", compact ? "mt-1.5 h-6 w-6" : "mt-1.5 h-7 w-7")}
      />
      <div className="relative min-w-0 flex-1">
        <div
          className={cn(
            "dm-well border border-border/80 bg-background transition-all focus-within:border-[#B55E27]/60 focus-within:ring-2 focus-within:ring-[#B55E27]/15 dark:border-white/[0.08] dark:bg-[#0D0E11] dark:focus-within:border-[#E29763]/55 dark:focus-within:ring-[#E29763]/15",
            compact ? "rounded-2xl px-3 pt-2 pb-1.5" : "rounded-[20px] px-3.5 pt-2.5 pb-2",
          )}
        >
          {replyingToName && (
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                <CornerDownRight className="h-3 w-3 shrink-0 text-[#B55E27] dark:text-[#E29763]" />
                <span>
                  Replying to{" "}
                  <strong className="font-semibold text-foreground">
                    {replyingToName}
                  </strong>
                </span>
              </span>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground dark:hover:bg-white/[0.06]"
                >
                  <X className="h-3 w-3" />
                  <span>Cancel</span>
                </button>
              )}
            </div>
          )}

          <textarea
            ref={inputRef}
            rows={1}
            value={displayValue}
            maxLength={2000}
            aria-label={placeholder}
            placeholder={placeholder}
            onChange={(event) => {
              const text = event.target.value;
              const position = event.target.selectionStart;
              setContent(encodeMentions(text, content));
              caretRef.current = position;
              const match = text
                .slice(0, position)
                .match(/(?:^|\s)@([^@\s\[\]]*)$/);
              setMentionOpen(!!match);
              mentionStartRef.current = match
                ? position - match[1].length - 1
                : null;
              setMentionQuery(match?.[1] ?? "");
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                if (mentionOpen) {
                  setMentionOpen(false);
                } else if (onCancel) {
                  onCancel();
                }
              } else if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !mentionOpen
              ) {
                event.preventDefault();
                void handleSubmit();
              }
            }}
            className={cn(
              "w-full resize-none border-0 bg-transparent p-0 leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none",
              compact ? "text-[13px]" : "text-[13.5px]",
            )}
          />

          {/* Attached GIF / Sticker Previews */}
          {attachedMedia.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {attachedMedia.map((item, idx) => (
                <div
                  key={`${item.url}-${idx}`}
                  className="relative overflow-hidden rounded-xl border border-border/70 bg-muted/40"
                >
                  <img
                    src={item.url}
                    alt={item.label}
                    className={cn(
                      "block object-cover",
                      item.kind === "sticker"
                        ? "h-16 w-16 object-contain p-1"
                        : "h-20 max-w-[140px]",
                    )}
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${item.label}`}
                    onClick={() =>
                      setAttachedMedia((prev) =>
                        prev.filter((_, i) => i !== idx),
                      )
                    }
                    className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Compact Single Bottom Toolbar */}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/50 pt-1.5 dark:border-white/[0.06]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Mention a teammate"
                aria-label="Mention a teammate"
                onClick={() => {
                  caretRef.current =
                    inputRef.current?.selectionStart ?? displayValue.length;
                  mentionStartRef.current = null;
                  setMentionQuery("");
                  setMentionOpen((v) => !v);
                }}
                className={cn(
                  "flex items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground dark:hover:bg-white/[0.06]",
                  compact ? "h-7 w-7" : "h-8 w-8",
                )}
              >
                <AtSign className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
              </button>

              <CommentPopCulturePicker
                iconOnly
                onInsertEmoji={insertEmojiAtCaret}
                onInsertGif={(gif) =>
                  attachMedia({
                    kind: "gif",
                    url: gif.url,
                    label: gif.label,
                  })
                }
                onInsertSticker={(sticker) =>
                  attachMedia({
                    kind: "sticker",
                    url: sticker.url,
                    label: sticker.label,
                  })
                }
              />
            </div>

            <div className="flex items-center gap-2">
              {displayValue.length > 1500 && (
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {displayValue.length.toLocaleString()} / 2,000
                </span>
              )}
              <Button
                type="button"
                size="sm"
                disabled={!canSubmit}
                onClick={() => void handleSubmit()}
                className={cn(
                  "gap-1.5 rounded-full text-xs",
                  compact ? "h-7 px-3" : "h-8 px-3.5",
                )}
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {submitLabel}
              </Button>
            </div>
          </div>
        </div>

        {/* Inline Mention Picker Popover */}
        {mentionOpen && (
          <div className="dm-card absolute bottom-full left-0 z-30 mb-2 w-72 max-w-[calc(100vw-3rem)] rounded-2xl border border-border bg-popover p-2 shadow-xl">
            <Input
              value={mentionQuery}
              onChange={(event) => setMentionQuery(event.target.value)}
              aria-label="Find a teammate to mention"
              placeholder="Find a teammate…"
              className="mb-2 h-8 text-xs"
            />
            <div className="max-h-44 space-y-0.5 overflow-y-auto">
              {filteredMentionUsers.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent"
                  onClick={() => {
                    if (mentionStartRef.current === null) {
                      inputRef.current?.setSelectionRange(
                        caretRef.current,
                        caretRef.current,
                      );
                    }
                    insertMention(person);
                  }}
                >
                  <UserAvatar
                    name={person.name}
                    avatarUrl={person.avatarUrl}
                    size="xs"
                  />
                  <span className="truncate font-medium">{person.name}</span>
                </button>
              ))}
              {!filteredMentionUsers.length && (
                <p className="px-2 py-2 text-xs text-muted-foreground">
                  No teammates found.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </fieldset>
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
  type CommentPage = Awaited<ReturnType<typeof getSocialComments>>;
  type CommentItem = CommentPage["comments"][number];
  type ReplyItem = CommentItem["replies"][number];
  type AnyComment = CommentItem | ReplyItem;

  const [page, setPage] = useState<CommentPage>({
    comments: [],
    hasMore: false,
  });
  const [openPickerCommentId, setOpenPickerCommentId] = useState<string | null>(
    null,
  );
  const [replyTarget, setReplyTarget] = useState<{
    threadId: string;
    targetCommentId: string;
    authorName: string;
    initialContent: string;
    nonce: number;
  } | null>(null);
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>(
    {},
  );
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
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

  async function submitComment(finalPayload: string, parentId?: string | null) {
    try {
      const result = await commentOnSocialPost(postId, finalPayload, parentId);
      if (result.error) {
        toast.error(result.error);
        return false;
      }
      if (parentId) {
        const threadId = replyTarget?.threadId ?? parentId;
        setExpandedThreads((prev) => ({ ...prev, [threadId]: true }));
        setReplyTarget(null);
      }
      await load();
      await onChange();
      return true;
    } catch {
      toast.error("Could not post right now. Try again.");
      return false;
    }
  }

  async function toggleCommentReaction(comment: AnyComment, emoji: string) {
    const existingMine = comment.reactions.find((r) => r.userId === me.id);
    const removing = existingMine?.emoji === emoji;

    const patchReactions = <T extends AnyComment>(item: T): T => {
      if (item.id !== comment.id) return item;
      const others = item.reactions.filter((r) => r.userId !== me.id);
      if (removing) return { ...item, reactions: others };
      return {
        ...item,
        reactions: [
          ...others,
          {
            userId: me.id,
            emoji,
            user: { name: me.name, avatarUrl: me.avatarUrl },
          },
        ],
      };
    };

    // Optimistic update for both top-level comments and nested replies
    setPage((prev) => ({
      ...prev,
      comments: prev.comments.map((c) => ({
        ...patchReactions(c),
        replies: c.replies.map((r) => patchReactions(r)),
      })),
    }));

    try {
      const res = await reactToSocialComment(comment.id, emoji);
      if (res.error) {
        toast.error(res.error);
        await load();
      }
    } catch {
      toast.error("Could not update reaction.");
      await load();
    }
  }

  async function handleDeleteComment(targetId: string) {
    setBusyDeleteId(targetId);
    try {
      await deleteSocialComment(targetId);
      setPage((previous) => ({
        ...previous,
        comments: previous.comments
          .filter((item) => item.id !== targetId)
          .map((item) => ({
            ...item,
            replies: item.replies.filter((reply) => reply.id !== targetId),
          })),
      }));
      if (replyTarget?.threadId === targetId || replyTarget?.targetCommentId === targetId) {
        setReplyTarget(null);
      }
      await onChange();
    } catch {
      toast.error("Could not delete comment.");
    } finally {
      setBusyDeleteId(null);
    }
  }

  function startReply(threadId: string, item: AnyComment, isNestedReply: boolean) {
    // When replying to someone else's nested reply, pre-tag them so it's clear who you're answering
    const initialMention =
      isNestedReply && item.authorId !== me.id
        ? `@[${item.author.name}](${item.authorId}) `
        : "";
    setExpandedThreads((prev) => ({ ...prev, [threadId]: true }));
    setReplyTarget({
      threadId,
      targetCommentId: item.id,
      authorName: item.author.name,
      initialContent: initialMention,
      nonce: Date.now(),
    });
  }

  function renderCommentRow(
    item: AnyComment,
    threadId: string,
    isReply: boolean,
  ) {
    const grouped = reactions
      .map(({ emoji, label }) => {
        const people = item.reactions.filter((r) => r.emoji === emoji);
        return {
          emoji,
          label,
          people,
          hasMine: people.some((r) => r.userId === me.id),
        };
      })
      .filter((g) => g.people.length > 0);

    return (
      <div
        key={item.id}
        className="group/comment flex items-start gap-2.5"
      >
        <UserAvatar
          name={item.author.name}
          avatarUrl={item.author.avatarUrl}
          size={isReply ? "xs" : "sm"}
          className={cn("mt-1 shrink-0", isReply ? "h-6 w-6" : "h-7 w-7")}
        />
        <div className="min-w-0 flex-1 space-y-1">
          {/* Comment Bubble */}
          <div
            className={cn(
              "rounded-2xl border border-border/60 bg-background/80 dark:border-white/[0.06] dark:bg-white/[0.035]",
              isReply ? "px-3 py-2" : "px-3.5 py-2.5",
            )}
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="truncate text-xs font-semibold text-foreground">
                  {item.author.name}
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {formatRelativeTime(item.createdAt)}
                </span>
              </div>
              {(item.authorId === me.id || me.role === "ADMIN") && (
                <button
                  type="button"
                  disabled={busyDeleteId === item.id}
                  aria-label={isReply ? "Delete reply" : "Delete comment"}
                  onClick={() => void handleDeleteComment(item.id)}
                  className="rounded-full p-1 text-muted-foreground opacity-0 transition-all hover:bg-destructive/10 hover:text-destructive group-hover/comment:opacity-100 focus-visible:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <CommentBody content={item.content} />
          </div>

          {/* Comment Reactions + Reply Row */}
          <div className="flex flex-wrap items-center gap-1 pl-1">
            {grouped.map((g) => {
              const names = g.people
                .map((p) => (p.userId === me.id ? "You" : p.user.name))
                .join(", ");
              return (
                <Tooltip key={g.emoji}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => void toggleCommentReaction(item, g.emoji)}
                      aria-pressed={g.hasMine}
                      className={cn(
                        "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11.5px] font-medium transition-all",
                        g.hasMine
                          ? "border-[#B55E27]/45 bg-[#FBF2EC] text-[#9E4F1E] dark:border-[#E29763]/40 dark:bg-[#E29763]/[0.15] dark:text-[#F0B489]"
                          : "border-border/70 bg-background/70 text-muted-foreground hover:border-border hover:text-foreground dark:bg-white/[0.03]",
                      )}
                    >
                      <span className="text-xs leading-none">{g.emoji}</span>
                      <span className="tabular-nums">{g.people.length}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipPortal>
                    <TooltipContent className="max-w-[min(18rem,calc(100vw-2rem))] break-words">
                      <p className="font-semibold">{g.label}</p>
                      <p className="text-muted-foreground">{names}</p>
                    </TooltipContent>
                  </TooltipPortal>
                </Tooltip>
              );
            })}

            <Popover
              open={openPickerCommentId === item.id}
              onOpenChange={(open) =>
                setOpenPickerCommentId(open ? item.id : null)
              }
            >
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`React to ${item.author.name}'s ${isReply ? "reply" : "comment"}`}
                  className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground dark:hover:bg-white/[0.06]"
                >
                  <SmilePlus className="h-3.5 w-3.5" />
                  <span>React</span>
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                side="top"
                className="w-auto rounded-full border border-border/80 bg-popover/95 p-1 shadow-lg backdrop-blur-md"
              >
                <div className="flex items-center gap-0.5">
                  {reactions.map(({ emoji, label }) => {
                    const hasMine = item.reactions.some(
                      (r) => r.userId === me.id && r.emoji === emoji,
                    );
                    return (
                      <button
                        key={emoji}
                        type="button"
                        title={label}
                        aria-label={label}
                        onClick={() => {
                          setOpenPickerCommentId(null);
                          void toggleCommentReaction(item, emoji);
                        }}
                        className={cn(
                          "flex h-8 w-8 items-center justify-center rounded-full text-base transition-transform hover:scale-115 hover:bg-accent/70",
                          hasMine &&
                            "bg-[#FBF2EC] ring-1 ring-[#B55E27]/50 dark:bg-[#E29763]/20 dark:ring-[#E29763]/50",
                        )}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>

            <button
              type="button"
              onClick={() => startReply(threadId, item, isReply)}
              className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground dark:hover:bg-white/[0.06]"
            >
              <CornerDownRight className="h-3 w-3" />
              <span>Reply</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      className="space-y-3.5 border-t border-border/60 bg-muted/20 px-4 py-4 dark:bg-white/[0.015] md:px-5"
      aria-label="Comments"
    >
      {/* Comment Threads */}
      {page.comments.length > 0 && (
        <div className="space-y-3.5">
          {page.comments.map((comment) => {
            const isReplyingHere = replyTarget?.threadId === comment.id;
            const totalReplies = comment.replies.length;
            const isExpanded = Boolean(expandedThreads[comment.id]) || totalReplies <= 2;
            const visibleReplies = isExpanded
              ? comment.replies
              : comment.replies.slice(-2);
            const hiddenCount = totalReplies - visibleReplies.length;

            return (
              <div key={comment.id} className="space-y-2">
                {renderCommentRow(comment, comment.id, false)}

                {(totalReplies > 0 || isReplyingHere) && (
                  <div className="ml-3.5 space-y-2.5 border-l-2 border-border/60 pl-3.5 pt-0.5 dark:border-white/[0.08]">
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedThreads((prev) => ({
                            ...prev,
                            [comment.id]: true,
                          }))
                        }
                        className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium text-[#B55E27] transition-colors hover:bg-[#FBF2EC] dark:text-[#E29763] dark:hover:bg-[#E29763]/10"
                      >
                        <CornerDownRight className="h-3.5 w-3.5" />
                        <span>
                          View {hiddenCount} earlier{" "}
                          {hiddenCount === 1 ? "reply" : "replies"}
                        </span>
                      </button>
                    )}

                    {visibleReplies.map((reply) =>
                      renderCommentRow(reply, comment.id, true),
                    )}

                    {isReplyingHere && replyTarget && (
                      <CommentComposer
                        key={`${replyTarget.threadId}-${replyTarget.nonce}`}
                        me={me}
                        users={users}
                        compact
                        autoFocus
                        initialContent={replyTarget.initialContent}
                        replyingToName={replyTarget.authorName}
                        placeholder={`Reply to ${replyTarget.authorName}…`}
                        submitLabel="Reply"
                        onCancel={() => setReplyTarget(null)}
                        onSubmit={(payload) =>
                          submitComment(payload, replyTarget.targetCommentId)
                        }
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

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

      {/* Sleek Unified Inline Comment Composer */}
      <CommentComposer
        me={me}
        users={users}
        placeholder={
          !loading && !page.comments.length
            ? "Be the first to comment…"
            : "Write a comment…"
        }
        submitLabel="Post"
        onSubmit={(payload) => submitComment(payload)}
      />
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
                {group.avatarUrl ? (
                  <img
                    src={group.avatarUrl}
                    alt=""
                    className="h-6 w-6 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <Users className="h-5 w-5 shrink-0 text-primary" />
                )}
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
