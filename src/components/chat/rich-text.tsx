"use client";

import { Fragment, useMemo, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Google Chat–style formatting:
 *   *bold*  _italic_  ~strike~  `inline code`  ```code block```
 * plus clickable links and @mention highlights.
 * Order matters: code first (nothing inside is formatted), then links
 * (so underscores in URLs don't become italics), then inline marks.
 */

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g;
const CODE_BLOCK_RE = /```(?:[a-z0-9+#-]*\n)?([\s\S]*?)```/gi;
const INLINE_CODE_RE = /`([^`\n]+)`/g;
const MARK_RE =
  /(\*(?=\S)[^*\n]*?\S\*|(?<![\p{L}\p{N}])_(?=\S)[^_\n]*?\S_(?![\p{L}\p{N}])|~(?=\S)[^~\n]*?\S~|\*\S\*|(?<![\p{L}\p{N}])_\S_(?![\p{L}\p{N}])|~\S~)/gu;

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface Ctx {
  mine: boolean;
  mentionRe: RegExp | null;
  meName: string;
  onMention?: (name: string) => void;
}

function renderMentions(text: string, ctx: Ctx, keyBase: string): ReactNode[] {
  if (!ctx.mentionRe) return [<Fragment key={keyBase}>{text}</Fragment>];
  const parts = text.split(ctx.mentionRe);
  return parts.map((part, i) => {
    if (i % 2 === 0) return <Fragment key={`${keyBase}-${i}`}>{part}</Fragment>;
    const isMe = part === `@${ctx.meName}` || part === "@all";
    const clickable = Boolean(ctx.onMention) && !isMe;
    const Tag = clickable ? "button" : "span";
    return (
      <Tag
        key={`${keyBase}-${i}`}
        {...(clickable
          ? {
              type: "button" as const,
              title: `Message ${part.slice(1)}`,
              onClick: () => ctx.onMention?.(part.slice(1)),
            }
          : {})}
        className={cn(
          "rounded-md px-1 py-px font-semibold",
          clickable &&
            "cursor-pointer underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/50",
          ctx.mine
            ? "bg-white/20 dark:bg-[#1A120C]/15"
            : isMe
            ? "bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#1A120C]"
            : "bg-[#FBF2EC] text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#F0B489]"
        )}
      >
        {part}
      </Tag>
    );
  });
}

function renderMarks(text: string, ctx: Ctx, keyBase: string, depth = 0): ReactNode[] {
  if (depth > 3) return renderMentions(text, ctx, keyBase);
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(MARK_RE)) {
    const start = match.index ?? 0;
    if (start > last) out.push(...renderMentions(text.slice(last, start), ctx, `${keyBase}-t${i}`));
    const token = match[0];
    const inner = token.slice(1, -1);
    const children = renderMarks(inner, ctx, `${keyBase}-m${i}`, depth + 1);
    const k = `${keyBase}-k${i}`;
    if (token[0] === "*") out.push(<strong key={k} className="font-semibold">{children}</strong>);
    else if (token[0] === "_") out.push(<em key={k}>{children}</em>);
    else out.push(<s key={k} className="opacity-80">{children}</s>);
    last = start + token.length;
    i++;
  }
  if (last < text.length) out.push(...renderMentions(text.slice(last), ctx, `${keyBase}-end`));
  return out;
}

function renderLinks(text: string, ctx: Ctx, keyBase: string): ReactNode[] {
  const parts = text.split(URL_RE);
  return parts.flatMap<ReactNode>((part, i) =>
    i % 2 === 1
      ? [
          <a
            key={`${keyBase}-a${i}`}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "break-all underline underline-offset-2",
              ctx.mine
                ? "decoration-white/60 hover:decoration-white dark:decoration-[#1A120C]/50"
                : "text-[#B55E27] decoration-[#B55E27]/40 hover:decoration-[#B55E27] dark:text-[#E8A677]"
            )}
          >
            {part}
          </a>,
        ]
      : renderMarks(part, ctx, `${keyBase}-p${i}`)
  );
}

function renderInlineCode(text: string, ctx: Ctx, keyBase: string): ReactNode[] {
  const parts = text.split(INLINE_CODE_RE);
  return parts.flatMap<ReactNode>((part, i) =>
    i % 2 === 1
      ? [
          <code
            key={`${keyBase}-c${i}`}
            className={cn(
              "rounded-md px-1.5 py-0.5 font-mono text-[12.5px]",
              ctx.mine
                ? "bg-black/15 dark:bg-[#1A120C]/15"
                : "bg-[#F1F2F5] text-[#B4232A] dark:bg-white/[0.07] dark:text-[#F0A3A3]"
            )}
          >
            {part}
          </code>,
        ]
      : renderLinks(part, ctx, `${keyBase}-l${i}`)
  );
}

export function RichMessageText({
  text,
  mine,
  mentionNames,
  meName,
  onMention,
}: {
  text: string;
  mine: boolean;
  mentionNames: string[];
  meName: string;
  /** Called with a mentioned member's name; makes mentions clickable. */
  onMention?: (name: string) => void;
}) {
  const mentionRe = useMemo(() => {
    const names = [...mentionNames, "all"]
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .map(escapeRe);
    return names.length ? new RegExp(`(@(?:${names.join("|")}))(?![\\w])`, "g") : null;
  }, [mentionNames]);

  const ctx: Ctx = { mine, mentionRe, meName, onMention };
  const blocks = text.split(CODE_BLOCK_RE);

  return (
    <>
      {blocks.map((block, i) =>
        i % 2 === 1 ? (
          <pre
            key={`b${i}`}
            className={cn(
              "my-1 overflow-x-auto whitespace-pre rounded-lg px-3 py-2 font-mono text-[12.5px] leading-relaxed",
              mine
                ? "bg-black/20 dark:bg-[#1A120C]/15"
                : "bg-[#F5F6F8] text-[#20232B] dark:bg-black/30 dark:text-[#E6E8EE]"
            )}
          >
            {block.replace(/\n$/, "")}
          </pre>
        ) : (
          <Fragment key={`b${i}`}>{renderInlineCode(block, ctx, `b${i}`)}</Fragment>
        )
      )}
    </>
  );
}

/** Strip formatting markers for previews and notifications. */
export function plainText(text: string): string {
  return text
    .replace(CODE_BLOCK_RE, (_m, code: string) => code)
    .replace(INLINE_CODE_RE, "$1")
    .replace(/(^|[\s(])([*_~])(\S(?:[^\n]*?\S)?)\2(?=[\s).,!?:;]|$)/g, "$1$3");
}
