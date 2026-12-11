"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Loader2,
  MessageCircle,
  Search,
  Users,
  X,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { useChat } from "@/components/chat/chat-provider";
import { PersonAvatar } from "@/components/chat/chat-utils";
import { GroupAvatarPicker } from "@/components/chat/group-avatar-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ChatUser } from "@/lib/chat/types";

export const GROUP_SWATCHES = [
  "#B55E27",
  "#3B7DD8",
  "#229A63",
  "#8B5CF6",
  "#C27D1A",
  "#2D86A8",
  "#C2416B",
  "#4673B8",
];

export function PeoplePicker({
  selected,
  onToggle,
  exclude = [],
  multi,
  maxHeight = 300,
}: {
  selected: string[];
  onToggle: (user: ChatUser) => void;
  exclude?: string[];
  multi: boolean;
  maxHeight?: number;
}) {
  const { directory, loadDirectory, onlineUserIds } = useChat();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(directory.length === 0);

  useEffect(() => {
    let alive = true;
    loadDirectory().finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [loadDirectory]);

  const people = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ex = new Set(exclude);
    return directory
      .filter((u) => !ex.has(u.id))
      .filter(
        (u) =>
          !q ||
          u.name.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.designation?.toLowerCase().includes(q) ||
          u.departmentName?.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const ao = onlineUserIds.has(a.id) ? 0 : 1;
        const bo = onlineUserIds.has(b.id) ? 0 : 1;
        return ao - bo || a.name.localeCompare(b.name);
      });
  }, [directory, exclude, onlineUserIds, query]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, email, role or team"
          aria-label="Search people"
          className="dm-well h-10 w-full rounded-full border border-[#E2E6EE] bg-white pl-9 pr-3 text-[13px] text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:outline-none focus:ring-2 focus:ring-[#B55E27]/15 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#E6E8EE] dark:focus:border-[#E29763]/60"
        />
      </div>
      <div className="-mx-1 overflow-y-auto px-1" style={{ maxHeight }}>
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-[#B55E27] dark:text-[#E29763]" />
          </div>
        ) : people.length === 0 ? (
          <p className="py-8 text-center text-[12.5px] text-[#8B919E]">
            {query ? `No one matches "${query}"` : "No teammates to add"}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {people.map((u) => {
              const isSel = selected.includes(u.id);
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => onToggle(u)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors",
                      isSel
                        ? "bg-[#FBF2EC] dark:bg-[#2A1E17]"
                        : "hover:bg-[#F5F6F8] dark:hover:bg-white/[0.04]"
                    )}
                  >
                    <PersonAvatar user={u} online={onlineUserIds.has(u.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-[#20232B] dark:text-[#E6E8EE]">
                        {u.name}
                      </span>
                      <span className="block truncate text-[12px] text-[#6B7280] dark:text-[#8B919E]">
                        {[u.designation, u.departmentName].filter(Boolean).join(" · ") ||
                          u.email}
                      </span>
                    </span>
                    {multi && (
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                          isSel
                            ? "border-[#B55E27] bg-[#B55E27] text-white dark:border-[#E29763] dark:bg-[#E29763] dark:text-[#1A120C]"
                            : "border-[#D5D9E2] dark:border-white/[0.15]"
                        )}
                      >
                        {isSel && <Check className="h-3 w-3" strokeWidth={3} />}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function NewChatDialog({
  open,
  onOpenChange,
  initialMode = "direct",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: "direct" | "group";
  onCreated: (conversationId: string) => void;
}) {
  const { openDirect, createGroup, directory } = useChat();
  const [mode, setMode] = useState<"direct" | "group">(initialMode);
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(GROUP_SWATCHES[0]);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setSelected([]);
      setName("");
      setDescription("");
      setColor(GROUP_SWATCHES[Math.floor(Math.random() * GROUP_SWATCHES.length)]);
      setAvatarUrl(null);
      setBusy(false);
    }
  }, [open, initialMode]);

  const selectedUsers = selected
    .map((id) => directory.find((u) => u.id === id))
    .filter(Boolean) as ChatUser[];

  const startDirect = async (user: ChatUser) => {
    if (busy) return;
    setBusy(true);
    const conv = await openDirect(user.id);
    setBusy(false);
    if (conv) {
      onCreated(conv.id);
      onOpenChange(false);
    }
  };

  const submitGroup = async () => {
    if (!name.trim() || selected.length === 0 || busy) return;
    setBusy(true);
    const conv = await createGroup({
      name: name.trim(),
      description: description.trim() || undefined,
      memberIds: selected,
      color,
      avatarUrl,
    });
    setBusy(false);
    if (conv) {
      onCreated(conv.id);
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-[480px] gap-0 overflow-y-auto p-0">
        <DialogHeader className="px-6 pb-3 pt-6">
          <DialogTitle className="text-[17px]">New conversation</DialogTitle>
          <DialogDescription className="text-[12.5px]">
            Message one teammate directly, or bring a few people together in a group.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6">
          <div className="dm-well grid grid-cols-2 gap-1 rounded-full border border-[#E2E6EE] bg-[#F7F8FA] p-1 dark:border-white/[0.07] dark:bg-white/[0.03]">
            {(
              [
                { id: "direct", label: "Direct message", icon: MessageCircle },
                { id: "group", label: "Create group", icon: Users },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  setSelected([]);
                }}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-full py-1.5 text-[12.5px] font-medium transition-colors",
                  mode === t.id
                    ? "bg-white text-[#9E4F1E] shadow-sm dark:bg-[#2A1E17] dark:text-[#F0B489]"
                    : "text-[#6B7280] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:text-[#E6E8EE]"
                )}
              >
                <t.icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {mode === "group" && (
          <div className="space-y-3 px-6 pt-4">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] text-[15px] font-semibold text-white transition-colors",
                  avatarUrl && "border border-[#EAECF0] dark:border-white/[0.10]"
                )}
                style={avatarUrl ? undefined : { backgroundColor: color }}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Group avatar preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (name.trim() || "G").slice(0, 1).toUpperCase()
                )}
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                placeholder="Group name, e.g. Design Sync"
                aria-label="Group name"
                className="dm-well h-10 flex-1 rounded-full border border-[#E2E6EE] bg-white px-4 text-[13.5px] text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:outline-none focus:ring-2 focus:ring-[#B55E27]/15 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#E6E8EE] dark:focus:border-[#E29763]/60"
              />
            </div>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              placeholder="What's this group for? (optional)"
              aria-label="Group description"
              className="dm-well h-9 w-full rounded-full border border-[#E2E6EE] bg-white px-4 text-[12.5px] text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#E6E8EE]"
            />
            <GroupAvatarPicker
              value={avatarUrl}
              onChange={setAvatarUrl}
              disabled={busy}
            />
            {!avatarUrl && (
              <div className="flex items-center gap-1.5">
                <span className="mr-1 text-[11.5px] text-[#8B919E]">Color</span>
                {GROUP_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Use color ${c}`}
                    onClick={() => setColor(c)}
                    className={cn(
                      "h-5 w-5 rounded-full transition-transform hover:scale-110",
                      color === c &&
                        "ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#13151A]"
                    )}
                    style={{ backgroundColor: c, ...(color === c ? { ["--tw-ring-color" as string]: c } : {}) }}
                  />
                ))}
              </div>
            )}
            {selectedUsers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedUsers.map((u) => (
                  <span
                    key={u.id}
                    className="flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F7F8FA] py-0.5 pl-0.5 pr-1.5 text-[12px] text-[#20232B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#E6E8EE]"
                  >
                    <PersonAvatar user={u} size="xs" />
                    {u.name.split(" ")[0]}
                    <button
                      type="button"
                      aria-label={`Remove ${u.name}`}
                      onClick={() => setSelected((s) => s.filter((x) => x !== u.id))}
                      className="rounded-full text-[#9CA3AF] hover:text-[#20232B] dark:hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="px-6 pb-2 pt-4">
          <PeoplePicker
            multi={mode === "group"}
            selected={selected}
            maxHeight={mode === "group" ? 240 : 340}
            onToggle={(u) => {
              if (mode === "direct") {
                void startDirect(u);
              } else {
                setSelected((s) =>
                  s.includes(u.id) ? s.filter((x) => x !== u.id) : [...s, u.id]
                );
              }
            }}
          />
        </div>

        {mode === "group" && (
          <div className="flex items-center justify-between gap-3 border-t border-[#EAECF0] px-6 py-4 dark:border-white/[0.06]">
            <span className="text-[12px] text-[#8B919E]">
              {selected.length
                ? `${selected.length + 1} people including you`
                : "Pick at least one person"}
            </span>
            <button
              type="button"
              onClick={submitGroup}
              disabled={!name.trim() || selected.length === 0 || busy}
              className="flex items-center gap-2 rounded-full bg-[#B55E27] px-5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#9E4F1E] disabled:opacity-50 dark:bg-[#E29763] dark:text-[#1A120C]"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create group
            </button>
          </div>
        )}
        {mode === "direct" && busy && (
          <div className="flex justify-center pb-4">
            <Loader2 className="h-4 w-4 animate-spin text-[#B55E27] dark:text-[#E29763]" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
