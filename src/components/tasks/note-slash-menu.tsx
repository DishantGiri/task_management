"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import {
  Calendar,
  CheckSquare,
  Clock,
  Code2,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Table2,
  Type,
} from "@/components/icons";
import { cn } from "@/lib/utils";

export interface NoteSlashMenuHandle {
  onKeyDown: (event: KeyboardEvent) => boolean;
  isOpen: () => boolean;
}

interface SlashCommandItem {
  id: string;
  title: string;
  description: string;
  shortcut: string;
  group: "Basic Blocks" | "Media & Data" | "Quick Inserts";
  keywords: string[];
  icon: ComponentType<{ className?: string }>;
  run: (editor: Editor, helpers: SlashCommandHelpers) => void;
}

interface SlashCommandHelpers {
  onInsertLink: () => void;
  onInsertImage: () => void;
}

interface SlashState {
  from: number;
  to: number;
  query: string;
  top: number;
  left: number;
  openAbove: boolean;
}

const MENU_WIDTH = 296;
const MENU_MAX_HEIGHT = 344;

const SLASH_COMMANDS: SlashCommandItem[] = [
  // Basic Blocks
  {
    id: "text",
    title: "Text",
    description: "Plain paragraph text",
    shortcut: "/text",
    group: "Basic Blocks",
    keywords: ["text", "paragraph", "plain", "p"],
    icon: Type,
    run: (editor) => {
      editor.chain().focus().setParagraph().run();
    },
  },
  {
    id: "h1",
    title: "Heading 1",
    description: "Large section heading",
    shortcut: "/h1",
    group: "Basic Blocks",
    keywords: ["h1", "heading1", "heading", "title", "big"],
    icon: Heading1,
    run: (editor) => {
      editor.chain().focus().toggleHeading({ level: 1 }).run();
    },
  },
  {
    id: "h2",
    title: "Heading 2",
    description: "Medium section heading",
    shortcut: "/h2",
    group: "Basic Blocks",
    keywords: ["h2", "heading2", "heading", "subtitle"],
    icon: Heading2,
    run: (editor) => {
      editor.chain().focus().toggleHeading({ level: 2 }).run();
    },
  },
  {
    id: "h3",
    title: "Heading 3",
    description: "Small subsection heading",
    shortcut: "/h3",
    group: "Basic Blocks",
    keywords: ["h3", "heading3", "heading", "subheading"],
    icon: Heading3,
    run: (editor) => {
      editor.chain().focus().toggleHeading({ level: 3 }).run();
    },
  },
  {
    id: "todo",
    title: "To-do List",
    description: "Track tasks with checkboxes",
    shortcut: "/todo",
    group: "Basic Blocks",
    keywords: ["todo", "task", "checklist", "checkbox", "check", "done"],
    icon: CheckSquare,
    run: (editor) => {
      editor.chain().focus().toggleTaskList().run();
    },
  },
  {
    id: "bullet",
    title: "Bulleted List",
    description: "Create a simple bulleted list",
    shortcut: "/bullet",
    group: "Basic Blocks",
    keywords: ["bullet", "ul", "list", "unordered", "points"],
    icon: List,
    run: (editor) => {
      editor.chain().focus().toggleBulletList().run();
    },
  },
  {
    id: "numbered",
    title: "Numbered List",
    description: "Create a numbered list",
    shortcut: "/number",
    group: "Basic Blocks",
    keywords: ["number", "numbered", "ol", "ordered", "list", "1"],
    icon: ListOrdered,
    run: (editor) => {
      editor.chain().focus().toggleOrderedList().run();
    },
  },
  {
    id: "quote",
    title: "Quote",
    description: "Capture a quote or callout",
    shortcut: "/quote",
    group: "Basic Blocks",
    keywords: ["quote", "blockquote", "callout", "note"],
    icon: Quote,
    run: (editor) => {
      editor.chain().focus().toggleBlockquote().run();
    },
  },
  {
    id: "code",
    title: "Code Block",
    description: "Formatted code snippet",
    shortcut: "/code",
    group: "Basic Blocks",
    keywords: ["code", "codeblock", "snippet", "pre", "programming"],
    icon: Code2,
    run: (editor) => {
      editor.chain().focus().toggleCodeBlock().run();
    },
  },
  {
    id: "divider",
    title: "Divider",
    description: "Visually separate blocks",
    shortcut: "/divider",
    group: "Basic Blocks",
    keywords: ["divider", "hr", "line", "separator", "rule"],
    icon: Minus,
    run: (editor) => {
      editor.chain().focus().setHorizontalRule().run();
    },
  },

  // Media & Data
  {
    id: "table",
    title: "Table",
    description: "Insert a 3×3 table with header",
    shortcut: "/table",
    group: "Media & Data",
    keywords: ["table", "grid", "spreadsheet", "columns", "rows"],
    icon: Table2,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    },
  },
  {
    id: "image",
    title: "Image",
    description: "Embed or upload an image",
    shortcut: "/image",
    group: "Media & Data",
    keywords: ["image", "img", "photo", "picture", "upload"],
    icon: ImageIcon,
    run: (_editor, helpers) => {
      helpers.onInsertImage();
    },
  },
  {
    id: "link",
    title: "Link",
    description: "Insert a clickable URL",
    shortcut: "/link",
    group: "Media & Data",
    keywords: ["link", "url", "href", "website"],
    icon: LinkIcon,
    run: (_editor, helpers) => {
      helpers.onInsertLink();
    },
  },

  // Quick Inserts
  {
    id: "date",
    title: "Today's Date",
    description: "Insert today's formatted date",
    shortcut: "/date",
    group: "Quick Inserts",
    keywords: ["date", "today", "day", "calendar"],
    icon: Calendar,
    run: (editor) => {
      const formatted = new Date().toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      editor.chain().focus().insertContent(`${formatted} `).run();
    },
  },
  {
    id: "time",
    title: "Current Time",
    description: "Insert the current timestamp",
    shortcut: "/time",
    group: "Quick Inserts",
    keywords: ["time", "now", "clock", "timestamp"],
    icon: Clock,
    run: (editor) => {
      const formatted = new Date().toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      });
      editor.chain().focus().insertContent(`${formatted} `).run();
    },
  },
  {
    id: "meeting",
    title: "Meeting Notes",
    description: "Date, agenda & action items template",
    shortcut: "/meeting",
    group: "Quick Inserts",
    keywords: ["meeting", "notes", "template", "agenda", "standup", "minutes"],
    icon: FileText,
    run: (editor) => {
      const today = new Date().toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: `Meeting Notes — ${today}` }],
          },
          {
            type: "paragraph",
            content: [
              { type: "text", marks: [{ type: "bold" }], text: "Attendees: " },
            ],
          },
          {
            type: "heading",
            attrs: { level: 3 },
            content: [{ type: "text", text: "Agenda" }],
          },
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [{ type: "paragraph" }],
              },
            ],
          },
          {
            type: "heading",
            attrs: { level: 3 },
            content: [{ type: "text", text: "Action Items" }],
          },
          {
            type: "taskList",
            content: [
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [{ type: "paragraph" }],
              },
            ],
          },
        ])
        .run();
    },
  },
];

interface NoteSlashMenuProps {
  editor: Editor | null;
  enabled: boolean;
  onInsertLink: () => void;
  onInsertImage: () => void;
}

export const NoteSlashMenu = forwardRef<NoteSlashMenuHandle, NoteSlashMenuProps>(
  function NoteSlashMenu({ editor, enabled, onInsertLink, onInsertImage }, ref) {
    const [slashState, setSlashState] = useState<SlashState | null>(null);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const dismissedAtPosRef = useRef<number | null>(null);
    const menuRef = useRef<HTMLDivElement | null>(null);
    const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

    const filteredCommands = useMemo(() => {
      if (!slashState) return [];
      const q = slashState.query.trim().toLowerCase();
      if (!q) return SLASH_COMMANDS;
      return SLASH_COMMANDS.filter(
        (cmd) =>
          cmd.title.toLowerCase().includes(q) ||
          cmd.description.toLowerCase().includes(q) ||
          cmd.shortcut.toLowerCase().includes(q) ||
          cmd.keywords.some((kw) => kw.includes(q))
      );
    }, [slashState]);

    // Group filtered commands while preserving flat index for keyboard nav
    const groupedCommands = useMemo(() => {
      const groups: Array<{
        label: SlashCommandItem["group"];
        items: Array<{ cmd: SlashCommandItem; flatIndex: number }>;
      }> = [];
      filteredCommands.forEach((cmd, idx) => {
        let group = groups.find((g) => g.label === cmd.group);
        if (!group) {
          group = { label: cmd.group, items: [] };
          groups.push(group);
        }
        group.items.push({ cmd, flatIndex: idx });
      });
      return groups;
    }, [filteredCommands]);

    const executeCommand = useCallback(
      (cmd: SlashCommandItem) => {
        if (!editor || !slashState) return;
        const { from, to } = slashState;
        setSlashState(null);
        dismissedAtPosRef.current = null;
        editor.chain().focus().deleteRange({ from, to }).run();
        cmd.run(editor, { onInsertLink, onInsertImage });
      },
      [editor, slashState, onInsertLink, onInsertImage]
    );

    // Sync slash state on editor text/selection changes
    const syncSlashState = useCallback(() => {
      if (!editor || !enabled || !editor.isEditable || !editor.isFocused) {
        setSlashState(null);
        return;
      }

      const { state, view } = editor;
      const { selection } = state;

      // Only trigger on collapsed cursor and never inside code blocks
      if (!selection.empty || editor.isActive("codeBlock")) {
        setSlashState(null);
        dismissedAtPosRef.current = null;
        return;
      }

      const { $from } = selection;
      const textBefore = $from.parent.textBetween(
        0,
        $from.parentOffset,
        "\0",
        "\0"
      );

      // Match `/` at line start or right after whitespace, followed by optional query
      const match = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9_-]{0,24})$/);
      if (!match) {
        setSlashState(null);
        dismissedAtPosRef.current = null;
        return;
      }

      const query = match[1] ?? "";
      const slashOffsetInParent = $from.parentOffset - query.length - 1;
      const from = $from.start() + slashOffsetInParent;
      const to = selection.from;

      // Respect Escape dismissal for this exact slash position
      if (dismissedAtPosRef.current === from) {
        setSlashState(null);
        return;
      }

      try {
        const coords = view.coordsAtPos(from);
        const viewportHeight = window.innerHeight;
        const viewportWidth = window.innerWidth;
        const spaceBelow = viewportHeight - coords.bottom;
        const openAbove = spaceBelow < MENU_MAX_HEIGHT + 16 && coords.top > 240;

        const left = Math.max(
          12,
          Math.min(coords.left, viewportWidth - MENU_WIDTH - 12)
        );
        const top = openAbove
          ? Math.max(12, coords.top - 8)
          : Math.min(viewportHeight - 24, coords.bottom + 6);

        setSlashState((prev) => {
          if (!prev || prev.query !== query) {
            setSelectedIndex(0);
          }
          return { from, to, query, top, left, openAbove };
        });
      } catch {
        setSlashState(null);
      }
    }, [editor, enabled]);

    useEffect(() => {
      if (!editor) return;
      const handleUpdate = () => syncSlashState();
      const handleBlur = () => {
        // Delay slightly so mousedown on menu items fires cleanly
        window.setTimeout(() => {
          if (!editor.isFocused) {
            setSlashState(null);
          }
        }, 120);
      };

      editor.on("update", handleUpdate);
      editor.on("selectionUpdate", handleUpdate);
      editor.on("blur", handleBlur);

      return () => {
        editor.off("update", handleUpdate);
        editor.off("selectionUpdate", handleUpdate);
        editor.off("blur", handleBlur);
      };
    }, [editor, syncSlashState]);

    // Keep selected item scrolled into view
    useEffect(() => {
      const el = itemRefs.current[selectedIndex];
      if (el) {
        el.scrollIntoView({ block: "nearest" });
      }
    }, [selectedIndex, slashState]);

    // Close on outside click
    useEffect(() => {
      if (!slashState) return;
      const handleClickOutside = (e: MouseEvent) => {
        if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
          setSlashState(null);
        }
      };
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [slashState]);

    // Expose keyboard handler to Tiptap's editorProps.handleKeyDown
    useImperativeHandle(
      ref,
      () => ({
        isOpen: () => Boolean(slashState),
        onKeyDown: (event: KeyboardEvent) => {
          if (!slashState) return false;

          if (event.key === "Escape") {
            event.preventDefault();
            dismissedAtPosRef.current = slashState.from;
            setSlashState(null);
            return true;
          }

          if (filteredCommands.length === 0) return false;

          if (event.key === "ArrowDown") {
            event.preventDefault();
            setSelectedIndex((prev) => (prev + 1) % filteredCommands.length);
            return true;
          }

          if (event.key === "ArrowUp") {
            event.preventDefault();
            setSelectedIndex(
              (prev) =>
                (prev - 1 + filteredCommands.length) % filteredCommands.length
            );
            return true;
          }

          if (event.key === "Enter" || event.key === "Tab") {
            event.preventDefault();
            const active =
              filteredCommands[selectedIndex] ?? filteredCommands[0];
            if (active) {
              executeCommand(active);
            }
            return true;
          }

          return false;
        },
      }),
      [slashState, filteredCommands, selectedIndex, executeCommand]
    );

    if (!slashState || typeof document === "undefined") {
      return null;
    }

    return createPortal(
      <div
        ref={menuRef}
        role="listbox"
        aria-label="Slash commands"
        style={{
          position: "fixed",
          left: slashState.left,
          top: slashState.top,
          width: MENU_WIDTH,
          transform: slashState.openAbove ? "translateY(-100%)" : undefined,
        }}
        className="z-[120] overflow-hidden rounded-2xl border border-[#E2E6EE] bg-white shadow-2xl dark:border-[#2A2D35] dark:bg-[#16181D]"
      >
        <div
          className="overflow-y-auto p-1.5"
          style={{ maxHeight: MENU_MAX_HEIGHT - 32 }}
        >
          {filteredCommands.length === 0 ? (
            <div className="px-3 py-5 text-center text-xs text-[#737987] dark:text-[#9CA3AF]">
              No commands match{" "}
              <span className="font-mono text-[#20232B] dark:text-[#E5E7EB]">
                /{slashState.query}
              </span>
            </div>
          ) : (
            groupedCommands.map((group, gIdx) => (
              <div key={group.label} className={cn(gIdx > 0 && "mt-1.5 pt-1.5 border-t border-[#F1F3F7] dark:border-[#24272F]")}>
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF] dark:text-[#6B7280]">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map(({ cmd, flatIndex }) => {
                    const Icon = cmd.icon;
                    const isActive = flatIndex === selectedIndex;
                    return (
                      <button
                        key={cmd.id}
                        ref={(el) => {
                          itemRefs.current[flatIndex] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          executeCommand(cmd);
                        }}
                        onMouseEnter={() => setSelectedIndex(flatIndex)}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors",
                          isActive
                            ? "bg-[#FBF2EC] text-[#20232B] dark:bg-[#B55E27]/20 dark:text-white"
                            : "text-[#20232B] hover:bg-[#F7F8FA] dark:text-[#E5E7EB] dark:hover:bg-[#1F2229]"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors",
                            isActive
                              ? "border-[#E6B898] bg-white text-[#B55E27] dark:border-[#B55E27]/50 dark:bg-[#1E1A17] dark:text-[#E29763]"
                              : "border-[#EAECF0] bg-[#F7F8FA] text-[#525866] dark:border-[#2A2D35] dark:bg-[#1D2027] dark:text-[#9CA3AF]"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium leading-tight">
                            {cmd.title}
                          </div>
                          <div className="truncate text-[10.5px] text-[#737987] dark:text-[#9CA3AF]">
                            {cmd.description}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-[#9CA3AF] dark:text-[#6B7280]">
                          {cmd.shortcut}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#F1F3F7] bg-[#F9FAFB] px-3 py-1.5 text-[10px] text-[#737987] dark:border-[#24272F] dark:bg-[#121418] dark:text-[#9CA3AF]">
          <span>↑↓ Navigate</span>
          <span>↵ Insert</span>
          <span>Esc Close</span>
        </div>
      </div>,
      document.body
    );
  }
);
