"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  LayeredMessagesSquare,
  Info,
  Maximize2,
  MessageCircle,
  MessagesSquare,
  Phone,
  Plus,
  Users,
  Video,
  X,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { useChat } from "@/components/chat/chat-provider";
import { ConversationList } from "@/components/chat/conversation-list";
import { MessageThread } from "@/components/chat/message-thread";
import { NewChatDialog } from "@/components/chat/new-chat-dialog";
import { ConversationDetails } from "@/components/chat/conversation-details";
import { PokeButton } from "@/components/chat/poke-button";
import {
  ConversationAvatar,
  conversationTitle,
  otherMembers,
} from "@/components/chat/chat-utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function HeaderIcon({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-full text-[#737987] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:bg-white/[0.06] dark:hover:text-white"
    >
      {children}
    </button>
  );
}

export function ChatBubble() {
  const pathname = usePathname();
  const {
    me,
    conversations,
    totalUnread,
    typing,
    onlineUserIds,
    bubbleOpen: open,
    setBubbleOpen: setOpen,
    bubbleConversationId: activeId,
    setBubbleConversationId: setActiveId,
    pokeSignal,
    activeCalls,
    currentCall,
    joinCall,
  } = useChat();
  const [nudging, setNudging] = useState(false);
  useEffect(() => {
    if (!pokeSignal) return;
    setNudging(true);
    const t = setTimeout(() => setNudging(false), 900);
    return () => clearTimeout(t);
  }, [pokeSignal]);
  const [showDetails, setShowDetails] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newMode, setNewMode] = useState<"direct" | "group">("direct");

  const onChatPage = pathname === "/chat" || pathname.startsWith("/chat/");

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [activeId, conversations]
  );

  const liveCall = useMemo(() => {
    if (!active) return null;
    return (
      Object.values(activeCalls).find(
        (r) => r.conversationId === active.id && r.participants.length > 0
      ) ?? null
    );
  }, [active, activeCalls]);

  useEffect(() => setShowDetails(false), [activeId]);

  // Esc closes the panel (unless a dialog/menu is handling it).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("[role=dialog][data-state=open]")) return;
      if (showDetails) setShowDetails(false);
      else setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen, showDetails]);

  if (onChatPage) return null;

  const openNew = (mode: "direct" | "group") => {
    setNewMode(mode);
    setNewOpen(true);
  };

  const typers = active ? Object.values(typing[active.id] || {}) : [];
  const other = active?.type === "DIRECT" ? otherMembers(active, me.id)[0] : null;
  const fullHref = active ? `/chat?c=${active.id}` : "/chat";

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="chat-panel"
            role="dialog"
            aria-label="Chat"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            style={{ transformOrigin: "bottom right" }}
            className="dm-card fixed inset-0 z-50 flex flex-col overflow-hidden bg-white dark:bg-[#111216] sm:inset-auto sm:bottom-[92px] sm:right-6 sm:h-[min(620px,calc(100dvh-120px))] sm:w-[392px] sm:rounded-[24px] sm:border sm:border-[#E2E6EE] sm:shadow-[0_24px_60px_-20px_rgba(15,23,42,0.35)] dark:sm:border-white/[0.08] dark:sm:shadow-[0_30px_70px_-20px_rgba(0,0,0,0.8)]"
          >
            {/* Header */}
            <div className="flex h-14 shrink-0 items-center gap-1.5 border-b border-[#EAECF0] px-2.5 dark:border-white/[0.06]">
              {active ? (
                <>
                  <HeaderIcon
                    label="Back to chats"
                    onClick={() => (showDetails ? setShowDetails(false) : setActiveId(null))}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </HeaderIcon>
                  <button
                    type="button"
                    onClick={() => setShowDetails((v) => !v)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-1 text-left"
                  >
                    <ConversationAvatar
                      conv={active}
                      meId={me.id}
                      size="sm"
                      online={other ? onlineUserIds.has(other.id) : undefined}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                        {conversationTitle(active, me.id)}
                      </span>
                      <span
                        className={cn(
                          "block truncate text-[11px]",
                          typers.length ? "text-[#B55E27] dark:text-[#E29763]" : "text-[#8B919E]"
                        )}
                      >
                        {typers.length
                          ? "typing…"
                          : active.type === "GROUP"
                          ? `${active.members.length} members`
                          : other && onlineUserIds.has(other.id)
                          ? "Online"
                          : other?.designation || "Offline"}
                      </span>
                    </span>
                  </button>
                  {liveCall ? (
                    <button
                      type="button"
                      disabled={currentCall?.roomId === liveCall.roomId}
                      onClick={() =>
                        joinCall({
                          roomId: liveCall.roomId,
                          conversationId: liveCall.conversationId,
                          meetingId: liveCall.meetingId,
                          title: liveCall.title,
                          initialVideo: true,
                        })
                      }
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
                        currentCall?.roomId === liveCall.roomId
                          ? "cursor-default bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                          : "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-[#071A10] dark:hover:bg-emerald-400"
                      )}
                    >
                      <Video className="h-3 w-3" />
                      {currentCall?.roomId === liveCall.roomId
                        ? "In call"
                        : `Join (${liveCall.participants.length})`}
                    </button>
                  ) : (
                    <>
                      <HeaderIcon
                        label="Audio call"
                        onClick={() =>
                          joinCall({
                            roomId: `conv:${active.id}`,
                            conversationId: active.id,
                            meetingId: null,
                            title: conversationTitle(active, me.id),
                            initialVideo: false,
                          })
                        }
                      >
                        <Phone className="h-4 w-4" />
                      </HeaderIcon>
                      <HeaderIcon
                        label="Video call"
                        onClick={() =>
                          joinCall({
                            roomId: `conv:${active.id}`,
                            conversationId: active.id,
                            meetingId: null,
                            title: conversationTitle(active, me.id),
                            initialVideo: true,
                          })
                        }
                      >
                        <Video className="h-4 w-4" />
                      </HeaderIcon>
                    </>
                  )}
                  {other && <PokeButton userId={other.id} name={other.name} />}
                  {active.type === "GROUP" && (
                    <PokeButton conversationId={active.id} name={active.name ?? "the group"} />
                  )}
                  <HeaderIcon label="Details" onClick={() => setShowDetails((v) => !v)}>
                    <Info className="h-4 w-4" />
                  </HeaderIcon>
                </>
              ) : (
                <>
                  <span className="flex flex-1 items-center gap-2 pl-2">
                    <LayeredMessagesSquare size={20} className="h-5 w-5" />
                    <span className="text-[14.5px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                      Chat
                    </span>
                    {totalUnread > 0 && (
                      <span className="rounded-full bg-[#FBF2EC] px-2 py-0.5 text-[11px] font-semibold text-[#9E4F1E] dark:bg-[#2A1E17] dark:text-[#F0B489]">
                        {totalUnread} unread
                      </span>
                    )}
                  </span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="New chat"
                        title="New chat"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#B55E27] text-white transition-colors hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="z-[60] w-48">
                      <DropdownMenuItem onClick={() => openNew("direct")}>
                        <MessageCircle className="h-3.5 w-3.5" /> Message a person
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => openNew("group")}>
                        <Users className="h-3.5 w-3.5" /> Create a group
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              )}
              <Link
                href={fullHref}
                onClick={() => setOpen(false)}
                aria-label="Open full chat"
                title="Open full chat"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#737987] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Link>
              <HeaderIcon label="Close chat" onClick={() => setOpen(false)}>
                <X className="h-4 w-4" />
              </HeaderIcon>
            </div>

            {/* Body */}
            <div className="relative min-h-0 flex-1 bg-[#F7F8FA] dark:bg-[#0D0E11]">
              {active ? (
                showDetails ? (
                  <div className="absolute inset-0 bg-white dark:bg-[#111216]">
                    <ConversationDetails
                      conversation={active}
                      onOpenConversation={(id) => setActiveId(id)}
                    />
                  </div>
                ) : (
                  <MessageThread
                    conversation={active}
                    compact
                    onExit={() => setActiveId(null)}
                  />
                )
              ) : (
                <div className="h-full bg-white dark:bg-[#111216]">
                  <ConversationList
                    compact
                    selectedId={null}
                    onSelect={(id) => setActiveId(id)}
                    onNewChat={() => openNew("direct")}
                  />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Launcher */}
      <motion.button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={open ? "Close chat" : totalUnread ? `Open chat, ${totalUnread} unread` : "Open chat"}
        aria-expanded={open}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className={cn(
          "fixed bottom-6 right-6 z-50 h-14 w-14 items-center justify-center rounded-full bg-[#B55E27] text-white shadow-[0_14px_30px_-10px_rgba(181,94,39,0.7)] ring-4 ring-white/70 transition-colors hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:shadow-[0_16px_36px_-12px_rgba(226,151,99,0.55)] dark:ring-[#0B0C0F]/80 dark:hover:bg-[#EBA77A]",
          open ? "hidden sm:flex" : "flex",
          nudging && "animate-[poke-nudge_0.9s_ease-in-out]"
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={open ? "close" : "open"}
            initial={{ rotate: -45, opacity: 0 }}
            animate={{ rotate: 0, opacity: 1 }}
            exit={{ rotate: 45, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex"
          >
            {open ? <X className="h-6 w-6" /> : <MessagesSquare className="h-6 w-6" />}
          </motion.span>
        </AnimatePresence>
        {!open && totalUnread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-white bg-[#DC2626] px-1 text-[11px] font-bold text-white dark:border-[#0B0C0F]">
            {totalUnread > 99 ? "99+" : totalUnread}
          </span>
        )}
      </motion.button>

      <NewChatDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        initialMode={newMode}
        onCreated={(id) => {
          setActiveId(id);
          setOpen(true);
        }}
      />
    </>
  );
}
