"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellOff,
  Loader2,
  LogOut,
  MailOpen,
  MessageSquarePlus,
  MoreHorizontal,
  Pin,
  PinOff,
  Search,
  Trash2,
  Users,
} from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useChat } from "@/components/chat/chat-provider";
import {
  ConversationAvatar,
  conversationTitle,
  formatListTime,
  messagePreview,
  otherMembers,
} from "@/components/chat/chat-utils";
import type { ChatConversationDTO, ChatMessageDTO } from "@/lib/chat/types";

type Filter = "all" | "unread" | "direct" | "groups";

function previewText(conv: ChatConversationDTO, meId: string): string {
  const m = conv.lastMessage;
  if (!m) return conv.type === "GROUP" ? "Group created" : "Say hello 👋";
  if (m.deletedAt) return "Message deleted";
  if (m.type === "SYSTEM") return messagePreview(m, 200);
  const body = messagePreview(m, 200);
  const prefix =
    m.senderId === meId
      ? "You: "
      : conv.type === "GROUP"
        ? `${m.sender.name.split(" ")[0]}: `
        : "";
  return prefix + body;
}

export function ConversationList({
  selectedId,
  onSelect,
  onNewChat,
  compact = false,
}: {
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNewChat?: () => void;
  compact?: boolean;
}) {
  const {
    conversations,
    me,
    typing,
    onlineUserIds,
    ready,
    searchMessages,
    focusMessage,
    setConversationPinned,
    markUnreadFrom,
    updateConversation,
    leaveConversation,
    deleteConversation,
  } = useChat();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [hits, setHits] = useState<ChatMessageDTO[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ChatConversationDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Message search (debounced) once the query is 2+ characters.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      const res = await searchMessages(q);
      setHits(res);
      setSearching(false);
    }, 250);
    return () => clearTimeout(t);
  }, [query, searchMessages]);

  const convById = useMemo(
    () => new Map(conversations.map((c) => [c.id, c])),
    [conversations],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((c) => {
      // Hide empty DMs the current user didn't open themselves.
      if (c.type === "DIRECT" && !c.lastMessage && c.createdById !== me.id) {
        return false;
      }
      if (filter === "unread" && c.unreadCount === 0) return false;
      if (filter === "direct" && c.type !== "DIRECT") return false;
      if (filter === "groups" && c.type !== "GROUP") return false;
      if (!q) return true;
      if (conversationTitle(c, me.id).toLowerCase().includes(q)) return true;
      return c.members.some((m) => m.user.name.toLowerCase().includes(q));
    });
  }, [conversations, filter, me.id, query]);

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "unread", label: "Unread" },
    { id: "direct", label: "People" },
    { id: "groups", label: "Groups" },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn(
          "space-y-2.5",
          compact ? "px-3 pb-2 pt-3" : "px-4 pb-3 pt-4",
        )}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats and messages"
            aria-label="Search conversations"
            className="dm-well h-9 w-full rounded-full border border-[#E2E6EE] bg-[#F7F8FA] pl-9 pr-3 text-[13px] text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:outline-none focus:ring-2 focus:ring-[#B55E27]/15 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#E6E8EE] dark:focus:border-[#E29763]/60 dark:focus:ring-[#E29763]/20"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn(
                "dm-pill shrink-0 rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
                filter === f.id
                  ? "bg-[#FBF2EC] text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#F0B489]"
                  : "text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:bg-white/[0.05] dark:hover:text-[#E6E8EE]",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!ready ? (
          <div className="space-y-1.5 px-2 pt-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-2xl px-2 py-2.5"
              >
                <div className="h-10 w-10 animate-pulse rounded-full bg-[#EEF0F4] dark:bg-white/[0.06]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/2 animate-pulse rounded bg-[#EEF0F4] dark:bg-white/[0.06]" />
                  <div className="h-2.5 w-3/4 animate-pulse rounded bg-[#EEF0F4] dark:bg-white/[0.04]" />
                </div>
              </div>
            ))}
          </div>
        ) : visible.length === 0 && !(hits && hits.length) ? (
          <div className="flex flex-col items-center px-6 pt-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FBF2EC] text-[#B55E27] dark:bg-[#2A1E17] dark:text-[#E29763]">
              {filter === "groups" ? (
                <Users className="h-5 w-5" />
              ) : (
                <MessageSquarePlus className="h-5 w-5" />
              )}
            </span>
            <p className="mt-3 text-[13px] font-medium text-[#20232B] dark:text-[#E6E8EE]">
              {query || filter !== "all"
                ? "Nothing matches"
                : "No conversations yet"}
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-[#6B7280] dark:text-[#8B919E]">
              {query || filter !== "all"
                ? "Try another name or filter."
                : "Message a teammate or start a group to get going."}
            </p>
            {onNewChat && !query && filter === "all" && (
              <button
                type="button"
                onClick={onNewChat}
                className="mt-4 rounded-full bg-[#B55E27] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C]"
              >
                Start a chat
              </button>
            )}
          </div>
        ) : (
          <>
            {query.trim().length >= 2 && visible.length > 0 && (
              <p className="px-3 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                Conversations
              </p>
            )}
            <ul className="space-y-0.5">
              {visible.map((c) => {
                const title = conversationTitle(c, me.id);
                const active = c.id === selectedId;
                const typers = Object.values(typing[c.id] || {});
                const other =
                  c.type === "DIRECT" ? otherMembers(c, me.id)[0] : null;
                const unread = c.unreadCount > 0;
                const canMarkUnread =
                  !unread && c.lastMessage && c.lastMessage.senderId !== me.id;
                return (
                  <li key={c.id} className="group/item relative">
                    <button
                      type="button"
                      onClick={() => onSelect(c.id)}
                      className={cn(
                        "group flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors",
                        active
                          ? "bg-[#FBF2EC] dark:bg-[#2A1E17]"
                          : "hover:bg-[#F5F6F8] dark:hover:bg-white/[0.035]",
                      )}
                    >
                      <ConversationAvatar
                        conv={c}
                        meId={me.id}
                        online={other ? onlineUserIds.has(other.id) : undefined}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span
                            className={cn(
                              "truncate text-[13.5px]",
                              unread
                                ? "font-semibold text-[#14171E] dark:text-white"
                                : "font-medium text-[#20232B] dark:text-[#E6E8EE]",
                            )}
                          >
                            {title}
                          </span>
                          {c.pinnedAt && (
                            <Pin
                              className="h-3 w-3 shrink-0 rotate-45 text-[#B55E27] dark:text-[#E29763]"
                              aria-label="Pinned"
                            />
                          )}
                          {c.isMuted && (
                            <BellOff className="h-3 w-3 shrink-0 text-[#9CA3AF]" />
                          )}
                          <span
                            className={cn(
                              "ml-auto shrink-0 text-[11px] tabular-nums transition-opacity group-hover/item:opacity-0",
                              unread
                                ? "font-semibold text-[#B55E27] dark:text-[#E29763]"
                                : "text-[#9CA3AF]",
                            )}
                          >
                            {formatListTime(
                              c.lastMessage?.createdAt ?? c.lastMessageAt,
                            )}
                          </span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <span
                            className={cn(
                              "truncate text-[12.5px]",
                              typers.length
                                ? "italic text-[#B55E27] dark:text-[#E29763]"
                                : unread
                                  ? "text-[#20232B] dark:text-[#D5D9E2]"
                                  : "text-[#6B7280] dark:text-[#8B919E]",
                            )}
                          >
                            {typers.length
                              ? c.type === "GROUP"
                                ? `${typers[0].name.split(" ")[0]} is typing…`
                                : "typing…"
                              : previewText(c, me.id)}
                          </span>
                          {unread && (
                            <span className="ml-auto flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-[#B55E27] px-1.5 text-[10.5px] font-semibold text-white dark:bg-[#E29763] dark:text-[#1A120C]">
                              {c.unreadCount > 99 ? "99+" : c.unreadCount}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Options for ${title}`}
                          className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full text-[#737987] opacity-0 transition-opacity hover:bg-[#EAECF0] hover:text-[#20232B] focus:opacity-100 group-hover/item:opacity-100 data-[state=open]:opacity-100 dark:hover:bg-white/[0.08] dark:hover:text-white"
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="z-[60] w-48">
                        <DropdownMenuItem
                          onClick={() =>
                            void setConversationPinned(c.id, !c.pinnedAt)
                          }
                        >
                          {c.pinnedAt ? (
                            <PinOff className="h-3.5 w-3.5" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" />
                          )}
                          {c.pinnedAt ? "Unpin" : "Pin to top"}
                        </DropdownMenuItem>
                        {canMarkUnread && (
                          <DropdownMenuItem
                            onClick={() =>
                              void markUnreadFrom(c.id, c.lastMessage!.id)
                            }
                          >
                            <MailOpen className="h-3.5 w-3.5" />
                            Mark as unread
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() =>
                            void updateConversation(c.id, { muted: !c.isMuted })
                          }
                        >
                          {c.isMuted ? (
                            <Bell className="h-3.5 w-3.5" />
                          ) : (
                            <BellOff className="h-3.5 w-3.5" />
                          )}
                          {c.isMuted ? "Unmute" : "Mute"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {c.type === "GROUP" && (
                          <DropdownMenuItem
                            className="text-red-600 focus:text-red-600 dark:text-red-400"
                            onClick={() => void leaveConversation(c.id)}
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            Leave group
                          </DropdownMenuItem>
                        )}
                        {(c.type === "DIRECT" ||
                          c.members.some(
                            (m) => m.userId === me.id && m.role === "ADMIN"
                          )) && (
                          <DropdownMenuItem
                            className="text-red-600 focus:text-red-600 dark:text-red-400"
                            onClick={() => setPendingDelete(c)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {c.type === "GROUP"
                              ? "Delete group"
                              : "Delete conversation"}
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                );
              })}
            </ul>

            {query.trim().length >= 2 && (
              <div className="pt-3">
                <p className="flex items-center gap-1.5 px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Messages
                  {searching && <Loader2 className="h-3 w-3 animate-spin" />}
                </p>
                {hits && hits.length === 0 && !searching ? (
                  <p className="px-3 py-2 text-[12px] text-[#8B919E]">
                    No messages match.
                  </p>
                ) : (
                  <ul className="space-y-0.5">
                    {(hits ?? []).map((m) => {
                      const conv = convById.get(m.conversationId);
                      if (!conv) return null;
                      return (
                        <li key={m.id}>
                          <button
                            type="button"
                            onClick={() => {
                              onSelect(m.conversationId);
                              focusMessage(m.conversationId, m.id);
                            }}
                            className="flex w-full items-start gap-2.5 rounded-2xl px-2.5 py-2 text-left hover:bg-[#F5F6F8] dark:hover:bg-white/[0.035]"
                          >
                            <ConversationAvatar
                              conv={conv}
                              meId={me.id}
                              size="sm"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline gap-2">
                                <span className="truncate text-[12.5px] font-semibold text-[#20232B] dark:text-[#E6E8EE]">
                                  {conversationTitle(conv, me.id)}
                                </span>
                                <span className="ml-auto shrink-0 text-[10.5px] text-[#9CA3AF]">
                                  {formatListTime(m.createdAt)}
                                </span>
                              </span>
                              <span className="line-clamp-2 text-[12px] text-[#6B7280] dark:text-[#8B919E]">
                                <span className="font-medium text-[#525866] dark:text-[#AEB4C0]">
                                  {m.senderId === me.id
                                    ? "You"
                                    : m.sender.name.split(" ")[0]}
                                  :
                                </span>{" "}
                                <HighlightMatch
                                  text={messagePreview(m, 200)}
                                  query={query.trim()}
                                />
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <Dialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {pendingDelete?.type === "GROUP"
                ? "Delete group conversation?"
                : "Delete conversation?"}
            </DialogTitle>
            <DialogDescription>
              {pendingDelete
                ? `This will permanently delete "${conversationTitle(pendingDelete, me.id)}" along with all messages, shared files, and conversation history for everyone in this chat. This cannot be undone.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={async () => {
                if (!pendingDelete) return;
                setDeleting(true);
                const ok = await deleteConversation(pendingDelete.id);
                setDeleting(false);
                if (ok) setPendingDelete(null);
              }}
            >
              {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-[#FBE3CC] px-0.5 text-inherit dark:bg-[#E29763]/30">
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}
