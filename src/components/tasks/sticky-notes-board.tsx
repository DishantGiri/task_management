"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  GripVertical,
  Loader2,
  Lock,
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
  reorderStickyNotesAction,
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
  createdAt: string;
  updatedAt: string;
}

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

function StickyCard({
  note,
  dragDisabled = false,
  onChangeLocal,
  onTogglePin,
  onChangeColor,
  onDelete,
}: {
  note: StickyNoteItem;
  dragDisabled?: boolean;
  onChangeLocal: (id: string, patch: Partial<StickyNoteItem>) => void;
  onTogglePin: (note: StickyNoteItem) => void;
  onChangeColor: (note: StickyNoteItem, color: StickyColor) => void;
  onDelete: (note: StickyNoteItem) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: note.id, disabled: dragDisabled });

  const dndStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const paperId = useId();
  const curlId = useId();
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const lastSavedRef = useRef({ title: note.title, content: note.content });
  const style = COLOR_STYLES[note.color] || COLOR_STYLES.amber;

  // Sync external updates (e.g. initial mount)
  useEffect(() => {
    setTitle(note.title);
    setContent(note.content);
    lastSavedRef.current = { title: note.title, content: note.content };
  }, [note.id]);

  // Silent 800ms auto-save when title or content actually changed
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

  return (
    <div
      ref={setNodeRef}
      style={dndStyle}
      className={cn(
        "relative min-h-[285px] w-full",
        isDragging && "z-30 opacity-90"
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
        animate="rest"
        whileHover={isDragging ? undefined : "hover"}
      >
        <motion.div
          variants={{
            rest: { rotate: -1.5, y: 0 },
            hover: { rotate: 1, y: -8 },
          }}
          transition={{ type: "spring", stiffness: 180, damping: 18 }}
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
              hover: { opacity: 0.34, x: 18, y: 0, scaleX: 1, scaleY: 0.68 },
            }}
            transition={{ type: "spring", stiffness: 180, damping: 18 }}
            style={{
              position: "absolute",
              right: "8%",
              bottom: "-3%",
              width: "58%",
              height: "11%",
              borderRadius: "50%",
              background: "rgba(0,0,0,0.32)",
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
              filter:
                "drop-shadow(0px 6px 6px rgba(0,0,0,0.08)) drop-shadow(0px 14px 14px rgba(0,0,0,0.08))",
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
          <div className="relative z-[2] flex h-full flex-col justify-between px-7 pt-6 pb-7 text-[#18181B]">
            <div className="space-y-2 flex-1 flex flex-col">
              <div className="flex items-start justify-between gap-1.5">
                {!dragDisabled && (
                  <button
                    type="button"
                    {...attributes}
                    {...listeners}
                    title="Drag to reorder"
                    aria-label="Drag to reorder sticky note"
                    className="mt-0.5 -ml-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-black/45 hover:bg-black/10 hover:text-black cursor-grab active:cursor-grabbing touch-none"
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                  </button>
                )}
                <input
                  type="text"
                  value={title}
                  maxLength={120}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title..."
                  className="w-full bg-transparent text-[15px] font-semibold text-[#050505] placeholder:text-black/40 focus:outline-none"
                />
                <div className="flex items-center gap-0.5 shrink-0">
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

              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Jot down a quick thought, reminder, or snippet..."
                className="flex-1 w-full resize-none bg-transparent text-[13.5px] leading-[1.45] text-[#18181B] placeholder:text-black/40 focus:outline-none min-h-[150px]"
              />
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
                      note.color === c &&
                        "ring-2 ring-offset-1 ring-black/60"
                    )}
                  />
                ))}
              </div>
              <span className="text-[10.5px] text-black/50">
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
  const [notes, setNotes] = useState<StickyNoteItem[]>(initialNotes);
  const [selectedColor, setSelectedColor] = useState<StickyColor>("amber");
  const [colorFilter, setColorFilter] = useState<"ALL" | StickyColor>("ALL");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreate = async (colorOverride?: StickyColor) => {
    setCreating(true);
    const color = colorOverride || selectedColor;
    const res = await createStickyNoteAction({
      title: "",
      content: "",
      color,
    });
    setCreating(false);
    if (res.error || !res.note) {
      toast.error(res.error || "Could not create sticky note");
      return;
    }
    setNotes((prev) => [res.note!, ...prev]);
  };

  const handleChangeLocal = (id: string, patch: Partial<StickyNoteItem>) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...patch } : n))
    );
  };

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

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const isFiltered = colorFilter !== "ALL" || search.trim() !== "";

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (colorFilter !== "ALL" && n.color !== colorFilter) return false;
        if (q) {
          return (
            n.title.toLowerCase().includes(q) ||
            n.content.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        if (a.position !== b.position) return a.position - b.position;
        return (
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      });
  }, [notes, colorFilter, search]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = filteredNotes.findIndex((n) => n.id === active.id);
    const newIndex = filteredNotes.findIndex((n) => n.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(filteredNotes, oldIndex, newIndex).map(
      (n, idx) => ({ ...n, position: idx })
    );

    const prevNotes = notes;
    setNotes(reordered);

    const res = await reorderStickyNotesAction(reordered.map((n) => n.id));
    if (res.error) {
      setNotes(prevNotes);
      toast.error(res.error);
    }
  };

  return (
    <div className="space-y-5">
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
            Quick color-coded personal sticky notes with instant auto-save.
          </p>
        </div>

        {/* Quick Color Picker + New Sticky Button */}
        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#EAECF0] bg-white px-2.5 h-8 shadow-subtle">
            {COLOR_KEYS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedColor(c)}
                title={`New sticky color: ${COLOR_STYLES[c].label}`}
                className={cn(
                  "h-3.5 w-3.5 rounded-full transition-transform hover:scale-110",
                  COLOR_STYLES[c].swatch,
                  selectedColor === c &&
                    "ring-2 ring-offset-1 ring-[#635BDB] dark:ring-offset-[#22262E]"
                )}
              />
            ))}
          </div>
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
              <span className={cn("h-2.5 w-2.5 rounded-full", COLOR_STYLES[c].swatch)} />
              <span className="hidden sm:inline">{COLOR_STYLES[c].label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Sticky Notes Wall */}
      {filteredNotes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D9DEE7] bg-white py-16 text-center">
          <StickyNote className="mx-auto h-7 w-7 text-[#9CA3AF] mb-2" />
          <p className="text-sm font-medium text-[#20232B]">
            {notes.length === 0
              ? "No sticky notes yet"
              : "No sticky notes match your filter"}
          </p>
          <p className="mt-1 text-xs text-[#737987] max-w-sm mx-auto">
            Create colorful quick-capture sticky notes for reminders, snippets,
            and daily thoughts — completely private to you.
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
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={filteredNotes.map((n) => n.id)}
            strategy={rectSortingStrategy}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 py-2">
              {filteredNotes.map((note) => (
                <StickyCard
                  key={note.id}
                  note={note}
                  dragDisabled={isFiltered}
                  onChangeLocal={handleChangeLocal}
                  onTogglePin={handleTogglePin}
                  onChangeColor={handleChangeColor}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
