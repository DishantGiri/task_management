"use client";

import { useMemo, useState } from "react";
import { Film, Search, Smile, SmilePlus, Sparkles, Sticker } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

export const QUICK_REACTION_EMOJIS = [
  "👍",
  "🔥",
  "🎉",
  "🚀",
  "😂",
  "❤️",
  "👀",
  "💯",
  "🙌",
  "🤯",
  "🧠",
  "☕",
  "🏆",
  "⚡",
] as const;

export const COMPOSER_EMOJIS = [
  "👍",
  "🔥",
  "🎉",
  "🚀",
  "😂",
  "❤️",
  "👀",
  "💯",
  "🙌",
  "🤯",
  "🧠",
  "☕",
  "🏆",
  "⚡",
  "✅",
  "🛠️",
  "🐛",
  "🎯",
  "💡",
  "🙏",
  "😎",
  "🫡",
  "🍿",
  "🚨",
] as const;

export interface CuratedGif {
  id: string;
  label: string;
  tags: string[];
  url: string;
}

export const CURATED_GIFS: CuratedGif[] = [
  {
    id: "ship-it",
    label: "Ship It!",
    tags: ["ship", "launch", "deploy", "rocket", "release"],
    url: "https://media.giphy.com/media/143vPc6b08locw/giphy.gif",
  },
  {
    id: "lgtm",
    label: "LGTM / Approved",
    tags: ["lgtm", "approve", "thumbs up", "nice", "good", "ok"],
    url: "https://media.giphy.com/media/111ebonMs90YLu/giphy.gif",
  },
  {
    id: "celebrate",
    label: "Party Time",
    tags: ["party", "celebrate", "win", "done", "yay", "office"],
    url: "https://media.giphy.com/media/artj92V8o75VPL7AeQ/giphy.gif",
  },
  {
    id: "this-is-fine",
    label: "This Is Fine",
    tags: ["fine", "fire", "bug", "prod", "mayday", "chaos"],
    url: "https://media.giphy.com/media/QMHoU66sBXqqLqYvGO/giphy.gif",
  },
  {
    id: "mind-blown",
    label: "Mind Blown",
    tags: ["mind", "blown", "wow", "genius", "amazing"],
    url: "https://media.giphy.com/media/xT0xeJpnrWC4XWblEk/giphy.gif",
  },
  {
    id: "high-five",
    label: "High Five",
    tags: ["high five", "team", "collab", "nice", "win"],
    url: "https://media.giphy.com/media/3oEjHV0z8S7WM4MwnK/giphy.gif",
  },
  {
    id: "coding-fast",
    label: "In The Zone",
    tags: ["code", "typing", "fast", "hack", "focus", "cat"],
    url: "https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif",
  },
  {
    id: "coffee",
    label: "Need Coffee",
    tags: ["coffee", "morning", "tired", "caffeine", "break"],
    url: "https://media.giphy.com/media/3oriO04qxVReM5rJEA/giphy.gif",
  },
  {
    id: "applause",
    label: "Standing Ovation",
    tags: ["clap", "applause", "bravo", "respect", "kudos"],
    url: "https://media.giphy.com/media/l3q2XhfQ8oCkm1Ts4/giphy.gif",
  },
  {
    id: "deal-with-it",
    label: "Deal With It",
    tags: ["cool", "shades", "boss", "fixed", "swag"],
    url: "https://media.giphy.com/media/1jnyRP4DorCh2/giphy.gif",
  },
  {
    id: "mic-drop",
    label: "Mic Drop",
    tags: ["mic", "drop", "done", "boom", "finish"],
    url: "https://media.giphy.com/media/15BuyagtKucHm/giphy.gif",
  },
  {
    id: "salute",
    label: "On It!",
    tags: ["salute", "roger", "on it", "copy", "yes"],
    url: "https://media.giphy.com/media/l0ExbnGIX9sMFS7PG/giphy.gif",
  },
];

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
          className="w-auto p-1.5 rounded-2xl border-[#EAECF0] dark:border-white/[0.09]"
        >
          <div className="grid grid-cols-7 gap-0.5">
            {QUICK_REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onToggleReaction(emoji);
                  setOpen(false);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-[#FBF2EC] dark:hover:bg-[#2A1E17] transition-transform hover:scale-115 active:scale-95"
              >
                {emoji}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function CommentPopCulturePicker({
  onInsertEmoji,
  onInsertGif,
  onInsertSticker,
}: {
  onInsertEmoji: (emoji: string) => void;
  onInsertGif: (gif: { url: string; label: string }) => void;
  onInsertSticker: (stickerId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"gifs" | "stickers" | "emoji">("gifs");
  const [query, setQuery] = useState("");
  const [customGifUrl, setCustomGifUrl] = useState("");

  const q = query.trim().toLowerCase();

  const filteredGifs = useMemo(() => {
    if (!q) return CURATED_GIFS;
    return CURATED_GIFS.filter(
      (g) =>
        g.label.toLowerCase().includes(q) ||
        g.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [q]);

  const filteredStickers = useMemo(() => {
    if (!q) return POP_STICKERS;
    return POP_STICKERS.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [q]);

  const handleInsertCustomGif = () => {
    const trimmed = customGifUrl.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/.+/i.test(trimmed)) return;
    onInsertGif({ url: trimmed, label: "GIF" });
    setCustomGifUrl("");
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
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
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="top"
        className="w-[340px] p-0 overflow-hidden rounded-2xl border-[#EAECF0] dark:border-white/[0.09]"
      >
        {/* Tabs Header */}
        <div className="flex items-center gap-1 border-b border-[#EAECF0] dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#111318] p-1.5">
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
                  setQuery("");
                }}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-white text-[#9E4F1E] shadow-sm ring-1 ring-[#B55E27]/20 dark:bg-[#2A1E17] dark:text-[#E29763] dark:ring-[#E29763]/25"
                    : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF] dark:hover:text-[#F1F3F7]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Search bar for GIFs & Stickers */}
        {tab !== "emoji" && (
          <div className="border-b border-[#EAECF0] dark:border-white/[0.07] px-2.5 py-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  tab === "gifs"
                    ? "Search GIFs (ship it, lgtm, coffee...)"
                    : "Search stickers (lgtm, mayday, bug...)"
                }
                className="h-8 w-full rounded-full border border-[#EAECF0] bg-[#F7F8FA] pl-8 pr-3 text-xs text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:outline-none dark:border-white/[0.09] dark:bg-[#151820] dark:text-[#F1F3F7] dark:focus:border-[#E29763]/60"
              />
            </div>
          </div>
        )}

        {/* Content Grid */}
        <div className="max-h-[250px] overflow-y-auto p-2.5">
          {tab === "gifs" && (
            <div className="space-y-2.5">
              {filteredGifs.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#737987]">
                  No GIFs matched &ldquo;{query}&rdquo;
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {filteredGifs.map((gif) => (
                    <button
                      key={gif.id}
                      type="button"
                      onClick={() => {
                        onInsertGif({ url: gif.url, label: gif.label });
                        setOpen(false);
                      }}
                      className="group relative h-24 overflow-hidden rounded-xl border border-[#EAECF0] bg-[#14161B] text-left transition-all hover:border-[#B55E27] dark:border-white/[0.08] dark:hover:border-[#E29763]"
                    >
                      <img
                        src={gif.url}
                        alt={gif.label}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2 py-1 text-[10.5px] font-medium text-white truncate">
                        {gif.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Paste custom GIF URL */}
              <div className="flex items-center gap-1.5 border-t border-[#EAECF0] dark:border-white/[0.08] pt-2">
                <input
                  type="url"
                  value={customGifUrl}
                  onChange={(e) => setCustomGifUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleInsertCustomGif();
                    }
                  }}
                  placeholder="Or paste any GIF URL (https://...)"
                  className="h-7 flex-1 rounded-full border border-[#EAECF0] bg-[#F7F8FA] px-2.5 text-[11px] text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:outline-none dark:border-white/[0.09] dark:bg-[#151820] dark:text-[#F1F3F7]"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!customGifUrl.trim().startsWith("http")}
                  onClick={handleInsertCustomGif}
                  className="h-7 rounded-full px-2.5 text-[11px]"
                >
                  Add
                </Button>
              </div>
            </div>
          )}

          {tab === "stickers" && (
            <div className="grid grid-cols-2 gap-2">
              {filteredStickers.map((sticker) => (
                <button
                  key={sticker.id}
                  type="button"
                  onClick={() => {
                    onInsertSticker(sticker.id);
                    setOpen(false);
                  }}
                  className={cn(
                    "group flex items-center gap-2 rounded-xl border bg-gradient-to-br p-2 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm active:scale-95",
                    sticker.gradient,
                    sticker.border
                  )}
                >
                  <span className="text-xl leading-none shrink-0 transition-transform group-hover:scale-110">
                    {sticker.emoji}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={cn(
                        "truncate text-[11px] font-extrabold tracking-wide",
                        sticker.text
                      )}
                    >
                      {sticker.title}
                    </p>
                    <p className="truncate text-[10px] text-[#525866] dark:text-[#C5CBD6]/80">
                      {sticker.subtitle}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {tab === "emoji" && (
            <div className="grid grid-cols-6 gap-1">
              {COMPOSER_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onInsertEmoji(emoji);
                    setOpen(false);
                  }}
                  className="flex h-9 w-full items-center justify-center rounded-xl text-lg hover:bg-[#FBF2EC] dark:hover:bg-[#2A1E17] transition-transform hover:scale-115 active:scale-95"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function StickerCard({ sticker }: { sticker: PopSticker }) {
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

function renderInlineMentions(text: string) {
  const parts = text.split(/(@[A-Za-z][A-Za-z0-9._-]*)/g);
  return parts.map((part, i) =>
    part.startsWith("@") ? (
      <span
        key={i}
        className="rounded bg-[#FBF2EC] px-1 py-0.5 font-medium text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#E29763]"
      >
        {part}
      </span>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

export function RichCommentContent({ content }: { content: string }) {
  // Parse out [gif:URL|LABEL] and [sticker:ID] tokens while preserving surrounding text
  const tokenRegex = /\[(gif|sticker):([^\]]+)\]/g;
  const gifs: { url: string; label: string }[] = [];
  const stickers: PopSticker[] = [];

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
        const sticker = STICKER_MAP.get(payload.trim());
        if (sticker) {
          stickers.push(sticker);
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
          {renderInlineMentions(cleanedText)}
        </p>
      )}

      {stickers.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {stickers.map((s, idx) => (
            <StickerCard key={`${s.id}-${idx}`} sticker={s} />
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
