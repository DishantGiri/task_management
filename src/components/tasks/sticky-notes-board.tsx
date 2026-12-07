"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  LayoutGrid,
  Loader2,
  Lock,
  Pencil,
  Pin,
  Plus,
  Search,
  StickyNote,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createStickyNoteAction,
  deleteStickyNoteAction,
  saveStickyLayoutAction,
  updateStickyNoteAction,
} from "@/actions/sticky-notes";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type StickyColor = "amber" | "lavender" | "mint" | "sky" | "rose";

export interface StickyNoteItem {
  id: string;
  title: string;
  content: string;
  color: StickyColor;
  isPinned: boolean;
  position: number;
  posX: number | null;
  posY: number | null;
  zIndex: number;
  createdAt: string;
  updatedAt: string;
}

const NOTE_WIDTH = 272;
const NOTE_HEIGHT = 292;
const CANVAS_PAD = 20;

const PAPER_REST_PATH =
  "M20 18 L380 18 L380 498 C260 506 140 510 20 502 Z";
const PAPER_HOVER_PATH =
  "M20 18 L380 18 L380 462 C342 482 270 498 20 502 Z";
const CURL_REST_PATH =
  "M317 496 C335 466 362 438.5 380 434.5 L380 492 C357 494.5 338.5 495 317 496 Z";
const CURL_HOVER_PATH =
  "M304 482 C328 424 360 400.5 380 394.5 L380 459 C356 470.5 329.5 477 304 482 Z";

const COLOR_STYLES: Record<
  StickyColor,
  {
    label: string;
    swatch: string;
    paperTop: string;
    paperMiddle: string;
    paperBottom: string;
    curlLight: string;
    curlDark: string;
    divider: string;
  }
> = {
  amber: {
    label: "Yellow",
    swatch: "bg-[#F4D968]",
    paperTop: "#FFF1A3",
    paperMiddle: "#FFF6BF",
    paperBottom: "#FFF0A0",
    curlLight: "#FFF8C8",
    curlDark: "#F4D968",
    divider: "border-black/10",
  },
  rose: {
    label: "Pink",
    swatch: "bg-[#F3A2C3]",
    paperTop: "#FFD6E7",
    paperMiddle: "#FFE5F0",
    paperBottom: "#FFC6DD",
    curlLight: "#FFEAF3",
    curlDark: "#F3A2C3",
    divider: "border-black/10",
  },
  sky: {
    label: "Blue",
    swatch: "bg-[#79BDEB]",
    paperTop: "#BFE3FF",
    paperMiddle: "#D8F0FF",
    paperBottom: "#AAD9FA",
    curlLight: "#E7F6FF",
    curlDark: "#79BDEB",
    divider: "border-black/10",
  },
  mint: {
    label: "Green",
    swatch: "bg-[#8ED26F]",
    paperTop: "#CFF6B8",
    paperMiddle: "#E1FBCF",
    paperBottom: "#B9EFA1",
    curlLight: "#ECFFE1",
    curlDark: "#8ED26F",
    divider: "border-black/10",
  },
  lavender: {
    label: "Orange",
    swatch: "bg-[#E8A34F]",
    paperTop: "#FFD39B",
    paperMiddle: "#FFE2BA",
    paperBottom: "#FFC478",
    curlLight: "#FFEBD1",
    curlDark: "#E8A34F",
    divider: "border-black/10",
  },
};

const COLOR_KEYS: StickyColor[] = ["amber", "rose", "sky", "mint", "lavender"];

function computeFallbackCoords(index: number, canvasWidth: number) {
  const cols = Math.max(1, Math.floor((canvasWidth - CANVAS_PAD) / (NOTE_WIDTH + 24)));
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: CANVAS_PAD + col * (NOTE_WIDTH + 24),
    y: CANVAS_PAD + row * (NOTE_HEIGHT + 24),
  };
}

function FreeformStickyCard({
  note,
  x,
  y,
  autoEdit = false,
  canvasRef,
  onBringToFront,
  onMoveLive,
  onMoveCommit,
  onChangeLocal,
  onTogglePin,
  onChangeColor,
  onDelete,
}: {
  note: StickyNoteItem;
  x: number;
  y: number;
  autoEdit?: boolean;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  onBringToFront: (id: string) => number;
  onMoveLive: (id: string, nextX: number, nextY: number) => void;
  onMoveCommit: (id: string, nextX: number, nextY: number, zIndex: number) => void;
  onChangeLocal: (id: string, patch: Partial<StickyNoteItem>) => void;
  onTogglePin: (note: StickyNoteItem) => void;
  onChangeColor: (note: StickyNoteItem, color: StickyColor) => void;
  onDelete: (note: StickyNoteItem) => void;
}) {
  const paperId = useId();
  const curlId = useId();
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [isEditing, setIsEditing] = useState(autoEdit);
  const [dragging, setDragging] = useState(false);
  const lastSavedRef = useRef({ title: note.title, content: note.content });
  const style = COLOR_STYLES[note.color] || COLOR_STYLES.amber;

  useEffect(() => {
    setTitle(note.title);
    setContent(note.content);
    lastSavedRef.current = { title: note.title, content: note.content };
  }, [note.id]);

  // Silent 800ms auto-save when title or content changes
  useEffect(() => {
    if (
      title === lastSavedRef.current.title &&
      content === lastSavedRef.current.content
    ) {
      return;
    }
    const timer = setTimeout(async () => {
      const nextTitle = title;
      const nextContent = content;
      const res = await updateStickyNoteAction({
        id: note.id,
        title: nextTitle,
        content: nextContent,
      });
      if (!res.error) {
        lastSavedRef.current = { title: nextTitle, content: nextContent };
        onChangeLocal(note.id, {
          title: nextTitle,
          content: nextContent,
          updatedAt: res.updatedAt || new Date().toISOString(),
        });
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [title, content, note.id, onChangeLocal]);

  const startDrag = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    // Never hijack clicks on action buttons or while actively editing text
    if (target.closest("button")) {
      onBringToFront(note.id);
      return;
    }
    if (isEditing && target.closest("input, textarea")) {
      onBringToFront(note.id);
      return;
    }

    e.preventDefault();
    const newZ = onBringToFront(note.id);
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const originX = x;
    const originY = y;
    let latestX = originX;
    let latestY = originY;
    let moved = false;

    setDragging(true);

    const onPointerMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      if (!moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      moved = true;

      const canvasWidth = canvasRef.current?.clientWidth || 1200;
      const maxX = Math.max(8, canvasWidth - NOTE_WIDTH - 8);
      latestX = Math.round(Math.min(Math.max(8, originX + dx), maxX));
      latestY = Math.round(Math.max(8, originY + dy));
      onMoveLive(note.id, latestX, latestY);
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      setDragging(false);
      if (moved) {
        onMoveCommit(note.id, latestX, latestY, newZ);
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  return (
    <div
      onPointerDown={startDrag}
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: NOTE_WIDTH,
        height: NOTE_HEIGHT,
        zIndex: dragging ? note.zIndex + 1000 : note.zIndex,
        touchAction: "none",
      }}
      className={cn(
        "select-none",
        dragging ? "cursor-grabbing" : "cursor-grab"
      )}
    >
      <motion.div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          overflow: "visible",
          perspective: 900,
        }}
        initial="rest"
        animate={dragging ? "hover" : "rest"}
        whileHover={dragging ? undefined : "hover"}
      >
        <motion.div
          variants={{
            rest: { rotate: -1.5, y: 0, scale: 1 },
            hover: { rotate: dragging ? 1.5 : 1, y: dragging ? -10 : -7, scale: dragging ? 1.03 : 1 },
          }}
          transition={{ type: "spring", stiffness: 200, damping: 18 }}
          style={{
            width: "100%",
            height: "100%",
            position: "relative",
            transformStyle: "preserve-3d",
            willChange: "transform",
          }}
          className="group flex flex-col justify-between"
        >
          {/* Grounded ambient curl shadow */}
          <motion.div
            variants={{
              rest: { opacity: 0.22, x: 8, y: 0, scaleX: 0.82, scaleY: 0.55 },
              hover: { opacity: 0.36, x: 18, y: 4, scaleX: 1, scaleY: 0.7 },
            }}
            transition={{ type: "spring", stiffness: 180, damping: 18 }}
            style={{
              position: "absolute",
              right: "8%",
              bottom: "-3%",
              width: "58%",
              height: "11%",
              borderRadius: "50%",
              background: "rgba(0,0,0,0.34)",
              filter: "blur(14px)",
              zIndex: 0,
              pointerEvents: "none",
              willChange: "transform, opacity",
            }}
          />

          {/* SVG Paper Sheet + Animated Corner Curl */}
          <svg
            width="100%"
            height="100%"
            viewBox="0 0 400 520"
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              inset: 0,
              overflow: "visible",
              zIndex: 1,
              pointerEvents: "none",
              filter: dragging
                ? "drop-shadow(0px 14px 20px rgba(0,0,0,0.18))"
                : "drop-shadow(0px 6px 6px rgba(0,0,0,0.08)) drop-shadow(0px 14px 14px rgba(0,0,0,0.08))",
            }}
          >
            <defs>
              <linearGradient id={paperId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={style.paperTop} />
                <stop offset="18%" stopColor={style.paperMiddle} />
                <stop offset="100%" stopColor={style.paperBottom} />
              </linearGradient>
              <linearGradient id={curlId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={style.curlLight} />
                <stop offset="100%" stopColor={style.curlDark} />
              </linearGradient>
            </defs>
            <motion.path
              variants={{
                rest: { d: PAPER_REST_PATH },
                hover: { d: PAPER_HOVER_PATH },
              }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
              fill={`url(#${paperId})`}
            />
            <motion.path
              variants={{
                rest: { d: CURL_REST_PATH, opacity: 0.3 },
                hover: { d: CURL_HOVER_PATH, opacity: 0.55 },
              }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
              fill={`url(#${curlId})`}
            />
          </svg>

          {/* Interactive Note Content Layer */}
          <div
            onDoubleClick={() => {
              onBringToFront(note.id);
              setIsEditing(true);
            }}
            className="sticky-paper-note relative z-[2] flex h-full flex-col justify-between px-6 pt-5 pb-7 text-[#111827]"
          >
            <div className="space-y-1.5 flex-1 flex flex-col min-h-0">
              <div className="flex items-start justify-between gap-1.5">
                {isEditing ? (
                  <input
                    type="text"
                    value={title}
                    maxLength={120}
                    autoFocus
                    onFocus={() => onBringToFront(note.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setIsEditing(false);
                    }}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Title..."
                    className="w-full bg-transparent text-[14.5px] font-semibold text-[#111827] placeholder:text-black/40 focus:outline-none select-text cursor-text"
                  />
                ) : (
                  <p className="w-full truncate text-[14.5px] font-semibold text-[#111827]">
                    {title.trim() || (
                      <span className="font-normal opacity-45">Untitled</span>
                    )}
                  </p>
                )}

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onBringToFront(note.id);
                      setIsEditing((v) => !v);
                    }}
                    className={cn(
                      "inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-black/10",
                      isEditing
                        ? "bg-black/10 text-[#16A34A]"
                        : "text-black/55 opacity-75 group-hover:opacity-100"
                    )}
                    title={isEditing ? "Done editing" : "Edit sticky note"}
                  >
                    {isEditing ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Pencil className="h-3 w-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePin(note)}
                    className={cn(
                      "inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-black/10",
                      note.isPinned
                        ? "text-[#5148C9]"
                        : "text-black/45 opacity-60 group-hover:opacity-100"
                    )}
                    title={note.isPinned ? "Unpin sticky" : "Pin sticky"}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(note)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-black/45 opacity-60 group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-700 transition-colors"
                    title="Delete sticky"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {isEditing ? (
                <textarea
                  value={content}
                  onFocus={() => onBringToFront(note.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setIsEditing(false);
                  }}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Jot down a quick thought, reminder, or snippet..."
                  className="flex-1 w-full resize-none bg-transparent text-[13px] leading-[1.45] text-[#111827] placeholder:text-black/40 focus:outline-none select-text cursor-text"
                />
              ) : (
                <div className="flex-1 w-full overflow-y-auto whitespace-pre-wrap break-words text-[13px] leading-[1.45] text-[#111827]">
                  {content.trim() || (
                    <span className="opacity-45">
                      Click the edit icon or double-click to write...
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Row: Color Swatches + Timestamp */}
            <div
              className={cn(
                "mt-2 pt-2 border-t flex items-center justify-between gap-2 pr-5",
                style.divider
              )}
            >
              <div className="flex items-center gap-1.5">
                {COLOR_KEYS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChangeColor(note, c)}
                    aria-label={`Change color to ${COLOR_STYLES[c].label}`}
                    title={COLOR_STYLES[c].label}
                    className={cn(
                      "h-3.5 w-3.5 rounded-full transition-transform hover:scale-110 border border-black/15",
                      COLOR_STYLES[c].swatch,
                      note.color === c && "ring-2 ring-offset-1 ring-black/60"
                    )}
                  />
                ))}
              </div>
              <span className="text-[10px] text-black/50">
                {formatRelativeTime(note.updatedAt)}
              </span>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

export function StickyNotesBoard({
  initialNotes,
}: {
  initialNotes: StickyNoteItem[];
}) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [notes, setNotes] = useState<StickyNoteItem[]>(() =>
    initialNotes.map((n, idx) => {
      if (n.posX !== null && n.posY !== null) return n;
      const fallback = computeFallbackCoords(idx, 1180);
      return { ...n, posX: fallback.x, posY: fallback.y };
    })
  );
  const [selectedColor, setSelectedColor] = useState<StickyColor>("amber");
  const [colorFilter, setColorFilter] = useState<"ALL" | StickyColor>("ALL");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [newlyCreatedId, setNewlyCreatedId] = useState<string | null>(null);

  const getNextZ = useCallback(
    (list: StickyNoteItem[]) =>
      list.reduce((max, n) => Math.max(max, n.zIndex || 1), 1) + 1,
    []
  );

  const handleBringToFront = useCallback((id: string) => {
    let assignedZ = 1;
    setNotes((prev) => {
      const maxZ = prev.reduce((m, n) => Math.max(m, n.zIndex || 1), 1);
      const target = prev.find((n) => n.id === id);
      if (target && target.zIndex >= maxZ) {
        assignedZ = target.zIndex;
        return prev;
      }
      assignedZ = maxZ + 1;
      return prev.map((n) => (n.id === id ? { ...n, zIndex: assignedZ } : n));
    });
    return assignedZ;
  }, []);

  const handleMoveLive = useCallback((id: string, nextX: number, nextY: number) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, posX: nextX, posY: nextY } : n))
    );
  }, []);

  const handleMoveCommit = useCallback(
    async (id: string, nextX: number, nextY: number, zIndex: number) => {
      const res = await updateStickyNoteAction({
        id,
        posX: nextX,
        posY: nextY,
        zIndex,
      });
      if (res.error) {
        toast.error(res.error);
      }
    },
    []
  );

  const handleCreate = async (colorOverride?: StickyColor) => {
    setCreating(true);
    const color = colorOverride || selectedColor;
    const canvasWidth = canvasRef.current?.clientWidth || 1000;
    const cascadeOffset = (notes.length % 7) * 28;
    const startX = Math.min(
      Math.max(CANVAS_PAD, CANVAS_PAD + cascadeOffset),
      Math.max(CANVAS_PAD, canvasWidth - NOTE_WIDTH - CANVAS_PAD)
    );
    const startY = CANVAS_PAD + cascadeOffset;
    const nextZ = getNextZ(notes);

    const res = await createStickyNoteAction({
      title: "",
      content: "",
      color,
      posX: startX,
      posY: startY,
      zIndex: nextZ,
    });
    setCreating(false);
    if (res.error || !res.note) {
      toast.error(res.error || "Could not create sticky note");
      return;
    }
    setNewlyCreatedId(res.note!.id);
    setNotes((prev) => [
      ...prev,
      {
        ...res.note!,
        posX: res.note!.posX ?? startX,
        posY: res.note!.posY ?? startY,
        zIndex: res.note!.zIndex ?? nextZ,
      },
    ]);
  };

  const handleTidyGrid = async () => {
    if (notes.length === 0) return;
    const canvasWidth = canvasRef.current?.clientWidth || 1180;
    const sorted = [...notes].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return a.zIndex - b.zIndex;
    });
    const laidOut = sorted.map((n, idx) => {
      const pos = computeFallbackCoords(idx, canvasWidth);
      return { ...n, posX: pos.x, posY: pos.y, zIndex: idx + 1 };
    });
    setNotes(laidOut);
    const res = await saveStickyLayoutAction(
      laidOut.map((n) => ({
        id: n.id,
        posX: n.posX ?? CANVAS_PAD,
        posY: n.posY ?? CANVAS_PAD,
        zIndex: n.zIndex,
      }))
    );
    if (res.error) {
      toast.error(res.error);
    } else {
      toast.success("Sticky notes tidied into a neat grid");
    }
  };

  const handleChangeLocal = useCallback(
    (id: string, patch: Partial<StickyNoteItem>) => {
      setNotes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, ...patch } : n))
      );
    },
    []
  );

  const handleTogglePin = async (note: StickyNoteItem) => {
    const nextPinned = !note.isPinned;
    handleChangeLocal(note.id, { isPinned: nextPinned });
    const res = await updateStickyNoteAction({
      id: note.id,
      isPinned: nextPinned,
    });
    if (res.error) {
      handleChangeLocal(note.id, { isPinned: note.isPinned });
      toast.error(res.error);
    }
  };

  const handleChangeColor = async (
    note: StickyNoteItem,
    color: StickyColor
  ) => {
    if (note.color === color) return;
    const prevColor = note.color;
    handleChangeLocal(note.id, { color });
    const res = await updateStickyNoteAction({ id: note.id, color });
    if (res.error) {
      handleChangeLocal(note.id, { color: prevColor });
      toast.error(res.error);
    }
  };

  const handleDelete = async (note: StickyNoteItem) => {
    const prev = notes;
    setNotes((curr) => curr.filter((n) => n.id !== note.id));
    const res = await deleteStickyNoteAction(note.id);
    if (res.error) {
      setNotes(prev);
      toast.error(res.error);
      return;
    }
    toast.success("Sticky note deleted");
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (colorFilter !== "ALL" && n.color !== colorFilter) return false;
      if (q) {
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [notes, colorFilter, search]);

  // Dynamically grow canvas height so dragged notes always fit comfortably
  const canvasHeight = useMemo(() => {
    const lowestBottom = filteredNotes.reduce(
      (max, n) => Math.max(max, (n.posY ?? CANVAS_PAD) + NOTE_HEIGHT + 64),
      620
    );
    return lowestBottom;
  }, [filteredNotes]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[24px] font-semibold tracking-tight text-[#20232B]">
              Sticky Notes
            </h1>
            <span className="inline-flex items-center gap-1 rounded-md border border-[#EAECF0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#737987] shadow-subtle">
              <Lock className="h-3 w-3 text-[#635BDB]" />
              Private to you
            </span>
          </div>
          <p className="text-[13px] text-[#737987] mt-0.5">
            Drag anywhere on the board, stack notes freely, and edit with
            instant auto-save.
          </p>
        </div>

        {/* Quick Color Picker + Tidy + New Sticky */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#EAECF0] bg-white px-2.5 h-8 shadow-subtle">
            {COLOR_KEYS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedColor(c)}
                title={`New sticky color: ${COLOR_STYLES[c].label}`}
                className={cn(
                  "h-3.5 w-3.5 rounded-full transition-transform hover:scale-110 border border-black/10",
                  COLOR_STYLES[c].swatch,
                  selectedColor === c &&
                    "ring-2 ring-offset-1 ring-[#635BDB] dark:ring-offset-[#22262E]"
                )}
              />
            ))}
          </div>
          {notes.length > 1 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleTidyGrid}
              title="Arrange all sticky notes into a neat grid"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Tidy Up
            </Button>
          )}
          <Button
            size="sm"
            disabled={creating}
            onClick={() => handleCreate()}
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            New Sticky
          </Button>
        </div>
      </div>

      {/* Search & Color Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[200px] sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#9CA3AF]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sticky notes..."
            className="h-8 w-full rounded-md border border-[#E2E6EE] bg-white pl-8 pr-3 text-xs focus:border-[#635BDB] focus:outline-none"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-md border border-[#EAECF0] bg-white p-0.5 shadow-subtle">
          <button
            type="button"
            onClick={() => setColorFilter("ALL")}
            className={cn(
              "rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors",
              colorFilter === "ALL"
                ? "bg-[#F0EFFF] text-[#5148C9]"
                : "text-[#737987] hover:text-[#20232B]"
            )}
          >
            All ({notes.length})
          </button>
          {COLOR_KEYS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColorFilter(c)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[4px] px-2 py-1 text-xs font-medium transition-colors",
                colorFilter === c
                  ? "bg-[#F0EFFF] text-[#5148C9]"
                  : "text-[#737987] hover:text-[#20232B]"
              )}
              title={COLOR_STYLES[c].label}
            >
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full border border-black/10",
                  COLOR_STYLES[c].swatch
                )}
              />
              <span className="hidden sm:inline">{COLOR_STYLES[c].label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Freeform Draggable & Stackable Canvas */}
      {filteredNotes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D9DEE7] bg-white py-16 text-center">
          <StickyNote className="mx-auto h-7 w-7 text-[#9CA3AF] mb-2" />
          <p className="text-sm font-medium text-[#20232B]">
            {notes.length === 0
              ? "No sticky notes yet"
              : "No sticky notes match your filter"}
          </p>
          <p className="mt-1 text-xs text-[#737987] max-w-sm mx-auto">
            Create colorful sticky notes, drag them anywhere on the board, and
            stack them freely — completely private to you.
          </p>
          {notes.length === 0 && (
            <Button
              size="sm"
              className="mt-4"
              disabled={creating}
              onClick={() => handleCreate("amber")}
            >
              <Plus className="h-3.5 w-3.5" />
              Create First Sticky Note
            </Button>
          )}
        </div>
      ) : (
        <div
          ref={canvasRef}
          style={{
            minHeight: canvasHeight,
            backgroundImage:
              "radial-gradient(circle, rgba(148,163,184,0.28) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
          className="relative w-full overflow-x-auto overflow-y-hidden rounded-xl border border-[#EAECF0] bg-[#FAFBFD] dark:bg-[#1E222A] dark:border-[#323846] shadow-subtle"
        >
          {filteredNotes.map((note, idx) => {
            const fallback = computeFallbackCoords(idx, 1180);
            return (
              <FreeformStickyCard
                key={note.id}
                note={note}
                x={note.posX ?? fallback.x}
                y={note.posY ?? fallback.y}
                autoEdit={note.id === newlyCreatedId}
                canvasRef={canvasRef}
                onBringToFront={handleBringToFront}
                onMoveLive={handleMoveLive}
                onMoveCommit={handleMoveCommit}
                onChangeLocal={handleChangeLocal}
                onTogglePin={handleTogglePin}
                onChangeColor={handleChangeColor}
                onDelete={handleDelete}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
