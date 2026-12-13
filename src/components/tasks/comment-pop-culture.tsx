"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  Film,
  Link2,
  Loader2,
  Search,
  Smile,
  SmilePlus,
  Sparkles,
  Sticker,
  X,
} from "lucide-react";
import { EmojiStyle, Theme, type EmojiClickData } from "emoji-picker-react";
import { useTheme } from "@/components/shared/theme-provider";
import { cn } from "@/lib/utils";
import { getTaskLinkKind } from "@/lib/task-links";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] w-full items-center justify-center">
      <Loader2 className="h-5 w-5 animate-spin text-[#B55E27] dark:text-[#E29763]" />
    </div>
  ),
});

const GIPHY_QUICK_TAGS = [
  { id: "trending", label: "Trending", query: "" },
  { id: "congratulations", label: "#congratulations", query: "congratulations" },
  { id: "thanks", label: "#thanks", query: "thank you" },
  { id: "celebrate", label: "#celebrate", query: "celebrate" },
  { id: "sorry", label: "#sorry", query: "sorry" },
  { id: "sleepy", label: "#sleepy", query: "sleepy" },
  { id: "coffee", label: "#coffee", query: "coffee" },
  { id: "thumbsup", label: "#thumbs up", query: "thumbs up" },
  { id: "mindblown", label: "#mind blown", query: "mind blown" },
  { id: "laugh", label: "#laugh", query: "laugh" },
  { id: "fire", label: "#fire", query: "fire" },
  { id: "teamwork", label: "#teamwork", query: "high five" },
] as const;

export interface GiphyMediaItem {
  id: string;
  label: string;
  previewUrl: string;
  url: string;
}

export interface PopSticker {
  id: string;
  title: string;
  subtitle: string;
  emoji: string;
  gradient: string;
  border: string;
  text: string;
  tags: string[];
}

export const POP_STICKERS: PopSticker[] = [
  {
    id: "ship-it",
    title: "SHIP IT!",
    subtitle: "Cleared for launch",
    emoji: "🚀",
    gradient:
      "from-[#FBF2EC] via-[#F6DFCF] to-[#EFC9AE] dark:from-[#2C1E16] dark:via-[#3A2519] dark:to-[#4B2E1E]",
    border: "border-[#B55E27]/40 dark:border-[#E29763]/45",
    text: "text-[#8A4216] dark:text-[#F4BC93]",
    tags: ["ship", "launch", "deploy", "release"],
  },
  {
    id: "lgtm",
    title: "LGTM",
    subtitle: "Looks great to merge",
    emoji: "✅",
    gradient:
      "from-emerald-50 via-emerald-100/80 to-teal-100 dark:from-emerald-950/70 dark:via-emerald-900/50 dark:to-teal-950/60",
    border: "border-emerald-400/50 dark:border-emerald-500/40",
    text: "text-emerald-800 dark:text-emerald-200",
    tags: ["lgtm", "approve", "qa", "review", "merge"],
  },
  {
    id: "this-is-fine",
    title: "THIS IS FINE",
    subtitle: "Totally under control",
    emoji: "🔥",
    gradient:
      "from-amber-50 via-orange-100/90 to-red-100 dark:from-amber-950/70 dark:via-orange-950/60 dark:to-red-950/60",
    border: "border-orange-400/50 dark:border-orange-500/40",
    text: "text-orange-900 dark:text-orange-200",
    tags: ["fine", "fire", "chaos", "urgent", "hotfix"],
  },
  {
    id: "bug-squashed",
    title: "BUG SQUASHED",
    subtitle: "Zero mercy",
    emoji: "🐛",
    gradient:
      "from-lime-50 via-emerald-100/70 to-green-100 dark:from-lime-950/60 dark:via-emerald-950/60 dark:to-green-950/60",
    border: "border-lime-500/45 dark:border-lime-400/35",
    text: "text-lime-900 dark:text-lime-200",
    tags: ["bug", "fix", "qa", "clean"],
  },
  {
    id: "coffee-first",
    title: "COFFEE FIRST",
    subtitle: "Loading brain...",
    emoji: "☕",
    gradient:
      "from-stone-100 via-amber-100/70 to-orange-100/70 dark:from-stone-900 dark:via-amber-950/60 dark:to-stone-900",
    border: "border-amber-600/35 dark:border-amber-500/35",
    text: "text-stone-800 dark:text-amber-200",
    tags: ["coffee", "morning", "break"],
  },
  {
    id: "no-notes",
    title: "10/10 NO NOTES",
    subtitle: "Chef's kiss",
    emoji: "✨",
    gradient:
      "from-yellow-50 via-amber-100/80 to-orange-100/80 dark:from-yellow-950/60 dark:via-amber-900/45 dark:to-orange-950/60",
    border: "border-amber-400/55 dark:border-amber-400/40",
    text: "text-amber-900 dark:text-amber-200",
    tags: ["perfect", "great", "kudos", "design"],
  },
  {
    id: "big-brain",
    title: "BIG BRAIN",
    subtitle: "200 IQ move",
    emoji: "🧠",
    gradient:
      "from-sky-50 via-cyan-100/80 to-blue-100 dark:from-sky-950/70 dark:via-cyan-950/60 dark:to-blue-950/60",
    border: "border-sky-400/50 dark:border-sky-400/40",
    text: "text-sky-900 dark:text-sky-200",
    tags: ["smart", "idea", "architecture", "genius"],
  },
  {
    id: "on-it",
    title: "ON IT!",
    subtitle: "Consider it done",
    emoji: "⚡",
    gradient:
      "from-amber-50 via-yellow-100 to-amber-100 dark:from-amber-950/70 dark:via-yellow-950/60 dark:to-amber-900/50",
    border: "border-yellow-500/50 dark:border-yellow-400/40",
    text: "text-amber-950 dark:text-yellow-200",
    tags: ["fast", "working", "started", "roger"],
  },
  {
    id: "nailed-it",
    title: "NAILED IT",
    subtitle: "Bullseye delivery",
    emoji: "🎯",
    gradient:
      "from-rose-50 via-pink-100/80 to-orange-100/70 dark:from-rose-950/70 dark:via-pink-950/50 dark:to-orange-950/50",
    border: "border-rose-400/45 dark:border-rose-400/40",
    text: "text-rose-900 dark:text-rose-200",
    tags: ["target", "goal", "win", "done"],
  },
  {
    id: "mayday",
    title: "MAYDAY!",
    subtitle: "All hands on deck",
    emoji: "🚨",
    gradient:
      "from-red-50 via-rose-100 to-red-100 dark:from-red-950/80 dark:via-rose-950/70 dark:to-red-900/60",
    border: "border-red-500/55 dark:border-red-500/50",
    text: "text-red-800 dark:text-red-200",
    tags: ["mayday", "urgent", "sos", "help", "blocked"],
  },
  {
    id: "high-five",
    title: "HIGH FIVE",
    subtitle: "Teamwork FTW",
    emoji: "🙌",
    gradient:
      "from-orange-50 via-[#FBF2EC] to-amber-100 dark:from-[#2B1D15] dark:via-[#362318] dark:to-amber-950/60",
    border: "border-[#B55E27]/40 dark:border-[#E29763]/45",
    text: "text-[#9E4F1E] dark:text-[#F0B286]",
    tags: ["team", "thanks", "collab", "kudos"],
  },
  {
    id: "plot-twist",
    title: "PLOT TWIST",
    subtitle: "Didn't see that coming",
    emoji: "🎬",
    gradient:
      "from-slate-100 via-zinc-100 to-stone-200/80 dark:from-slate-900 dark:via-zinc-900 dark:to-stone-800",
    border: "border-slate-400/45 dark:border-slate-500/40",
    text: "text-slate-800 dark:text-slate-200",
    tags: ["surprise", "scope", "change", "twist"],
  },
];

const STICKER_MAP = new Map(POP_STICKERS.map((s) => [s.id, s]));

export interface CommentReactionItem {
  id: string;
  emoji: string;
  userId: string;
  user: { id: string; name: string };
}

export function CommentReactionsBar({
  reactions = [],
  currentUserId,
  onToggleReaction,
}: {
  reactions?: CommentReactionItem[];
  currentUserId: string;
  onToggleReaction: (emoji: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const { resolvedTheme } = useTheme();
  const pickerTheme = resolvedTheme === "dark" ? Theme.DARK : Theme.LIGHT;

  const grouped = useMemo(() => {
    const map = new Map<
      string,
      { emoji: string; count: number; reactedByMe: boolean; names: string[] }
    >();
    for (const r of reactions) {
      const existing = map.get(r.emoji);
      if (existing) {
        existing.count += 1;
        if (r.userId === currentUserId) existing.reactedByMe = true;
        if (!existing.names.includes(r.user.name)) {
          existing.names.push(r.user.name);
        }
      } else {
        map.set(r.emoji, {
          emoji: r.emoji,
          count: 1,
          reactedByMe: r.userId === currentUserId,
          names: [r.user.name],
        });
      }
    }
    return Array.from(map.values());
  }, [reactions, currentUserId]);

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {grouped.map((g) => (
        <button
          key={g.emoji}
          type="button"
          onClick={() => onToggleReaction(g.emoji)}
          title={g.names.join(", ")}
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all active:scale-95",
            g.reactedByMe
              ? "border-[#B55E27]/50 bg-[#FBF2EC] text-[#9E4F1E] dark:border-[#E29763]/45 dark:bg-[#2A1E17] dark:text-[#E29763]"
              : "border-[#E2E6EE] bg-white/90 text-[#525866] hover:border-[#B55E27]/40 hover:bg-[#FBF2EC]/60 dark:border-white/[0.09] dark:bg-[#16181E] dark:text-[#C5CBD6] dark:hover:border-[#E29763]/35 dark:hover:bg-[#231A14]"
          )}
        >
          <span className="text-[12.5px] leading-none">{g.emoji}</span>
          <span className="tabular-nums">{g.count}</span>
        </button>
      ))}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Add reaction"
            title="Add reaction"
            className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-[#D5D9E2] bg-transparent px-2 text-[11px] text-[#737987] hover:border-[#B55E27]/50 hover:bg-[#FBF2EC]/70 hover:text-[#9E4F1E] dark:border-white/[0.12] dark:text-[#9CA3AF] dark:hover:border-[#E29763]/45 dark:hover:bg-[#2A1E17] dark:hover:text-[#E29763] transition-colors"
          >
            <SmilePlus className="h-3 w-3" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          side="top"
          className="w-auto p-0 border-0 bg-transparent shadow-none"
        >
          <EmojiPicker
            open={open}
            reactionsDefaultOpen
            theme={pickerTheme}
            emojiStyle={EmojiStyle.NATIVE}
            lazyLoadEmojis
            width={320}
            height={360}
            previewConfig={{ showPreview: false }}
            onReactionClick={(data: EmojiClickData) => {
              onToggleReaction(data.emoji);
              setOpen(false);
            }}
            onEmojiClick={(data: EmojiClickData) => {
              onToggleReaction(data.emoji);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function CommentPopCulturePicker({
  onInsertEmoji,
  onInsertGif,
  onInsertSticker,
  iconOnly = false,
}: {
  /** Render a round smiley icon button instead of the labelled "GIF / Sticker" one. */
  iconOnly?: boolean;
  onInsertEmoji: (emoji: string) => void;
  onInsertGif: (gif: { url: string; label: string }) => void;
  onInsertSticker: (sticker: { url: string; label: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"gifs" | "stickers" | "emoji">("gifs");
  const { resolvedTheme } = useTheme();
  const pickerTheme = resolvedTheme === "dark" ? Theme.DARK : Theme.LIGHT;
  const [query, setQuery] = useState("");
  const [activeTagId, setActiveTagId] = useState<string>("trending");
  const [items, setItems] = useState<GiphyMediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const tagsScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const updateTagScrollButtons = () => {
    const el = tagsScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    if (open && tab !== "emoji") {
      setTimeout(updateTagScrollButtons, 50);
    }
  }, [open, tab]);

  useEffect(() => {
    if (!open || tab === "emoji") return;

    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
          const params = new URLSearchParams({
            type: tab,
            limit: "24",
          });
          if (query.trim()) {
            params.set("q", query.trim());
          }
          const res = await fetch(`/api/giphy?${params.toString()}`, {
            signal: controller.signal,
          });
          const json = await res.json();
          if (!res.ok) {
            setItems([]);
            setErrorMsg(json.error || "Could not load Giphy results");
          } else {
            setItems(Array.isArray(json.data) ? json.data : []);
          }
        } catch (err) {
          if ((err as { name?: string })?.name !== "AbortError") {
            setItems([]);
            setErrorMsg("Unable to reach Giphy right now.");
          }
        } finally {
          setLoading(false);
        }
      },
      query.trim() ? 260 : 0
    );

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, tab, query]);

  const handleTagClick = (tag: (typeof GIPHY_QUICK_TAGS)[number]) => {
    setActiveTagId(tag.id);
    setQuery(tag.query);
  };

  const scrollTags = (direction: "left" | "right") => {
    const el = tagsScrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === "right" ? 180 : -180,
      behavior: "smooth",
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {iconOnly ? (
          <button
            type="button"
            aria-label="Emoji, GIF or sticker"
            title="Emoji, GIF or sticker"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#8B919E] transition-colors hover:bg-[#F3F4F6] hover:text-[#B55E27] data-[state=open]:text-[#B55E27] dark:hover:bg-white/[0.06] dark:hover:text-[#E29763] dark:data-[state=open]:text-[#E29763]"
          >
            <Smile className="h-[18px] w-[18px]" />
          </button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs text-[#525866] hover:bg-[#FBF2EC] hover:text-[#9E4F1E] dark:text-[#B4BAC6] dark:hover:bg-[#2A1E17] dark:hover:text-[#E29763]"
            title="Add GIF, Sticker, or Emoji"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
            GIF / Sticker
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="top"
        className="w-[388px] max-w-[calc(100vw-2rem)] p-3 rounded-[24px] border-[#EAECF0] bg-[#F4F6F9] dark:border-white/[0.09] dark:bg-[#111318] shadow-xl space-y-2.5"
      >
        {/* Top Pill Search Bar & Quick Hashtag Chips (for GIFs & Stickers) */}
        {tab !== "emoji" && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737987] dark:text-[#8B93A3]" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  const next = e.target.value;
                  setQuery(next);
                  setActiveTagId(next.trim() ? "" : "trending");
                }}
                placeholder={
                  tab === "gifs" ? "Search GIFs" : "Search Stickers"
                }
                className="h-10 w-full rounded-full border-2 border-[#B55E27]/75 bg-white pl-10 pr-9 text-[13px] text-[#20232B] placeholder:text-[#737987] focus:border-[#B55E27] focus:outline-none dark:border-[#E29763]/65 dark:bg-[#161921] dark:text-[#F4F6FA] dark:placeholder:text-[#8B93A3] dark:focus:border-[#E29763] transition-colors"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setActiveTagId("trending");
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#737987] hover:bg-black/5 hover:text-[#20232B] dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Scrollable Trending & Hashtag Chips */}
            <div className="relative flex items-center">
              {canScrollLeft && (
                <button
                  type="button"
                  onClick={() => scrollTags("left")}
                  aria-label="Scroll tags left"
                  className="absolute left-0 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-[#EBD3C0] bg-[#FCEFE4] text-[#9E4F1E] shadow-[0_2px_8px_rgba(15,23,42,0.18)] hover:bg-[#F7E1CF] dark:border-[#E29763]/30 dark:bg-[#2B2019] dark:text-[#E29763] dark:shadow-[0_2px_10px_rgba(0,0,0,0.6)] dark:hover:bg-[#35271E]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}

              <div
                ref={tagsScrollRef}
                onScroll={updateTagScrollButtons}
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {GIPHY_QUICK_TAGS.map((tag) => {
                  const isActive =
                    activeTagId === tag.id ||
                    (tag.id === "trending" && !query.trim());
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => handleTagClick(tag)}
                      className={cn(
                        "shrink-0 rounded-lg px-3 py-1 text-[12px] font-medium transition-colors",
                        isActive
                          ? "bg-[#FBF2EC] text-[#9E4F1E] border border-[#B55E27]/25 dark:bg-[#2A1E17] dark:text-[#E29763] dark:border-[#E29763]/30"
                          : "border border-[#D5D9E2] bg-white text-[#374151] hover:border-[#B55E27]/45 hover:text-[#9E4F1E] dark:border-white/[0.12] dark:bg-[#161921] dark:text-[#C5CBD6] dark:hover:border-[#E29763]/40 dark:hover:text-[#E29763]"
                      )}
                    >
                      {tag.label}
                    </button>
                  );
                })}
              </div>

              {canScrollRight && (
                <button
                  type="button"
                  onClick={() => scrollTags("right")}
                  aria-label="Scroll tags right"
                  className="absolute right-0 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-[#EBD3C0] bg-[#FCEFE4] text-[#9E4F1E] shadow-[0_2px_8px_rgba(15,23,42,0.18)] hover:bg-[#F7E1CF] dark:border-[#E29763]/30 dark:bg-[#2B2019] dark:text-[#E29763] dark:shadow-[0_2px_10px_rgba(0,0,0,0.6)] dark:hover:bg-[#35271E]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </>
        )}

        {/* Main Content Surface */}
        <div
          className={cn(
            "overflow-hidden rounded-2xl border border-[#EAECF0] bg-white dark:border-white/[0.08] dark:bg-[#16181E]",
            tab === "emoji" ? "p-0" : "p-1.5"
          )}
        >
          {tab === "gifs" && (
            <div className="h-[276px] overflow-y-auto pr-0.5">
              {loading ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#B55E27] dark:text-[#E29763]" />
                </div>
              ) : errorMsg ? (
                <p className="flex h-full items-center justify-center text-center text-xs text-[#737987] px-4">
                  {errorMsg}
                </p>
              ) : items.length === 0 ? (
                <p className="flex h-full items-center justify-center text-center text-xs text-[#737987] px-4">
                  No GIFs matched &ldquo;{query}&rdquo;
                </p>
              ) : (
                <div className="columns-3 gap-1.5 space-y-1.5">
                  {items.map((gif) => (
                    <button
                      key={gif.id}
                      type="button"
                      title={gif.label}
                      onClick={() => {
                        onInsertGif({ url: gif.url, label: gif.label });
                        setOpen(false);
                      }}
                      className="group block w-full break-inside-avoid overflow-hidden rounded-lg bg-[#14161B] transition-all hover:ring-2 hover:ring-[#B55E27] dark:hover:ring-[#E29763]"
                    >
                      <img
                        src={gif.previewUrl}
                        alt={gif.label}
                        loading="lazy"
                        className="block w-full h-auto object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "stickers" && (
            <div className="h-[276px] overflow-y-auto pr-0.5">
              {loading ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#B55E27] dark:text-[#E29763]" />
                </div>
              ) : errorMsg ? (
                <p className="flex h-full items-center justify-center text-center text-xs text-[#737987] px-4">
                  {errorMsg}
                </p>
              ) : items.length === 0 ? (
                <p className="flex h-full items-center justify-center text-center text-xs text-[#737987] px-4">
                  No stickers matched &ldquo;{query}&rdquo;
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {items.map((sticker) => (
                    <button
                      key={sticker.id}
                      type="button"
                      title={sticker.label}
                      onClick={() => {
                        onInsertSticker({
                          url: sticker.url,
                          label: sticker.label,
                        });
                        setOpen(false);
                      }}
                      className="group flex h-24 items-center justify-center overflow-hidden rounded-xl bg-[#F7F8FA] p-2 transition-all hover:bg-[#FBF2EC]/70 hover:ring-2 hover:ring-[#B55E27] dark:bg-[#1B1E26] dark:hover:bg-[#2A1E17]/70 dark:hover:ring-[#E29763]"
                    >
                      <img
                        src={sticker.previewUrl}
                        alt={sticker.label}
                        loading="lazy"
                        className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-110"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "emoji" && (
            <EmojiPicker
              theme={pickerTheme}
              emojiStyle={EmojiStyle.NATIVE}
              lazyLoadEmojis
              width="100%"
              height={328}
              previewConfig={{ showPreview: false }}
              skinTonesDisabled
              onEmojiClick={(data: EmojiClickData) => {
                onInsertEmoji(data.emoji);
                setOpen(false);
              }}
            />
          )}
        </div>

        {/* Bottom Pill Switcher (GIFs | Stickers | Emoji) */}
        <div className="flex items-center justify-center gap-2 pt-0.5">
          {[
            { id: "gifs" as const, label: "GIFs", icon: Film },
            { id: "stickers" as const, label: "Stickers", icon: Sticker },
            { id: "emoji" as const, label: "Emoji", icon: Smile },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id !== "emoji") {
                    setQuery("");
                    setActiveTagId("trending");
                  }
                }}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 px-3 text-[12.5px] font-semibold transition-all",
                  active
                    ? "bg-[#FBF2EC] text-[#9E4F1E] ring-1 ring-[#B55E27]/25 shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763] dark:ring-[#E29763]/30"
                    : "bg-white text-[#374151] hover:bg-[#FBF2EC]/50 hover:text-[#9E4F1E] dark:bg-[#191C23] dark:text-[#B4BAC6] dark:hover:bg-[#221A15] dark:hover:text-[#E29763]"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function LegacyStickerCard({ sticker }: { sticker: PopSticker }) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2.5 rounded-2xl border bg-gradient-to-br px-3.5 py-2 shadow-sm transition-transform hover:-rotate-1",
        sticker.gradient,
        sticker.border
      )}
    >
      <span className="text-2xl leading-none">{sticker.emoji}</span>
      <div>
        <p
          className={cn(
            "text-xs font-extrabold tracking-wider leading-tight",
            sticker.text
          )}
        >
          {sticker.title}
        </p>
        <p className="text-[10.5px] text-[#525866] dark:text-[#C5CBD6]/85 leading-tight mt-0.5">
          {sticker.subtitle}
        </p>
      </div>
    </div>
  );
}

function CommentInlineLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  const kind = getTaskLinkKind(href);
  const isSheet = kind === "spreadsheet";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={href}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[12px] font-medium align-baseline transition-colors hover:underline break-all",
        isSheet
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
          : "border-[#F2D8C4] bg-[#FBF2EC]/70 text-[#9E4F1E] dark:border-[#E29763]/30 dark:bg-[#2A1E17] dark:text-[#E8A677]"
      )}
    >
      {isSheet ? (
        <FileSpreadsheet className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <Link2 className="h-3 w-3 shrink-0" />
      )}
      <span className="max-w-[260px] truncate">{label}</span>
      <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
    </a>
  );
}

function renderInlineMentionsAndLinks(text: string) {
  const tokenRegex =
    /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"']+)|(@[A-Za-z][A-Za-z0-9._-]*)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <span key={`t-${keyIdx++}`}>{text.slice(lastIndex, match.index)}</span>
      );
    }

    const mdLabel = match[1];
    const mdUrl = match[2];
    const rawUrl = match[3];
    const mention = match[4];

    if (mdLabel && mdUrl) {
      nodes.push(
        <CommentInlineLink
          key={`ml-${keyIdx++}`}
          href={mdUrl}
          label={mdLabel}
        />
      );
    } else if (rawUrl) {
      const cleaned = rawUrl.replace(/[.,;!?)\]]+$/, "");
      const trailing = rawUrl.slice(cleaned.length);
      let displayLabel = cleaned;
      try {
        const parsed = new URL(cleaned);
        const host = parsed.hostname.replace(/^www\./, "");
        const pathPart =
          parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "";
        displayLabel = `${host}${pathPart}`.slice(0, 48);
        if (`${host}${pathPart}`.length > 48) displayLabel += "…";
      } catch {
        // keep cleaned
      }
      nodes.push(
        <CommentInlineLink
          key={`rl-${keyIdx++}`}
          href={cleaned}
          label={displayLabel}
        />
      );
      if (trailing) {
        nodes.push(<span key={`tr-${keyIdx++}`}>{trailing}</span>);
      }
    } else if (mention) {
      nodes.push(
        <span
          key={`m-${keyIdx++}`}
          className="rounded bg-[#FBF2EC] px-1 py-0.5 font-medium text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#E29763]"
        >
          {mention}
        </span>
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(<span key={`t-${keyIdx++}`}>{text.slice(lastIndex)}</span>);
  }

  return nodes;
}

export function RichCommentContent({ content }: { content: string }) {
  const tokenRegex = /\[(gif|sticker):([^\]]+)\]/g;
  const gifs: { url: string; label: string }[] = [];
  const giphyStickers: { url: string; label: string }[] = [];
  const legacyStickers: PopSticker[] = [];

  const cleanedText = content
    .replace(tokenRegex, (_match, type: string, payload: string) => {
      if (type === "gif") {
        const [rawUrl, rawLabel] = payload.split("|");
        const url = (rawUrl || "").trim();
        if (/^https?:\/\/.+/i.test(url)) {
          gifs.push({ url, label: (rawLabel || "GIF").trim() });
          return "";
        }
      } else if (type === "sticker") {
        const [rawFirst, rawLabel] = payload.split("|");
        const first = (rawFirst || "").trim();
        if (/^https?:\/\/.+/i.test(first)) {
          giphyStickers.push({
            url: first,
            label: (rawLabel || "Sticker").trim(),
          });
          return "";
        }
        const sticker = STICKER_MAP.get(first);
        if (sticker) {
          legacyStickers.push(sticker);
          return "";
        }
      }
      return _match;
    })
    .trim();

  return (
    <div className="mt-1 space-y-2">
      {cleanedText && (
        <p className="text-[13px] leading-relaxed text-[#374151] dark:text-[#D7DCE5] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
          {renderInlineMentionsAndLinks(cleanedText)}
        </p>
      )}

      {(giphyStickers.length > 0 || legacyStickers.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {giphyStickers.map((s, idx) => (
            <img
              key={`${s.url}-${idx}`}
              src={s.url}
              alt={s.label}
              title={s.label}
              loading="lazy"
              className="h-28 w-auto max-w-[160px] object-contain drop-shadow-sm"
            />
          ))}
          {legacyStickers.map((s, idx) => (
            <LegacyStickerCard key={`${s.id}-${idx}`} sticker={s} />
          ))}
        </div>
      )}

      {gifs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {gifs.map((g, idx) => (
            <div
              key={`${g.url}-${idx}`}
              className="group relative overflow-hidden rounded-xl border border-[#EAECF0] dark:border-white/[0.09] bg-[#14161B] max-w-[260px]"
            >
              <img
                src={g.url}
                alt={g.label}
                loading="lazy"
                className="max-h-44 w-full object-cover"
              />
              <span className="absolute left-2 top-2 rounded-full bg-black/65 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-white backdrop-blur-sm">
                GIF
              </span>
              {g.label && g.label !== "GIF" && (
                <div className="bg-black/65 px-2.5 py-1 text-[10.5px] text-white/90 truncate">
                  {g.label}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
