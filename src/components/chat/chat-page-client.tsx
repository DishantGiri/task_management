"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  LayeredMessagesSquare,
  BellOff,
  MessageCircle,
  MessagesSquare,
  PanelRight,
  Phone,
  Plus,
  Users,
  Video,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/avatar";
import { useChat } from "@/components/chat/chat-provider";
import { ConversationList } from "@/components/chat/conversation-list";
import { MessageThread } from "@/components/chat/message-thread";
import { NewChatDialog } from "@/components/chat/new-chat-dialog";
import { ConversationDetails } from "@/components/chat/conversation-details";
import { PokeButton } from "@/components/chat/poke-button";
import {
  ConversationAvatar,
  conversationSubtitle,
  conversationTitle,
  otherMembers,
} from "@/components/chat/chat-utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function ChatPageClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    me,
    conversations,
    ready,
    typing,
    onlineUserIds,
    bubbleOpen,
    bubbleConversationId,
    setBubbleOpen,
    activeCalls,
    currentCall,
    joinCall,
  } = useChat();

  const [selectedId, setSelectedId] = useState<string | null>(
    searchParams.get("c")
  );
  const [newOpen, setNewOpen] = useState(false);
  const [newMode, setNewMode] = useState<"direct" | "group">("direct");
  const [detailsOpen, setDetailsOpen] = useState(false);

  const select = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      const params = new URLSearchParams(searchParams.toString());
      if (id) params.set("c", id);
      else params.delete("c");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  // Keep in sync when navigating with ?c= (e.g. from the bubble's "open full view").
  useEffect(() => {
    const c = searchParams.get("c");
    if (c && c !== selectedId) setSelectedId(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // On this page, toast "Reply" actions select the thread here instead of the bubble.
  useEffect(() => {
    if (bubbleOpen) {
      if (bubbleConversationId) select(bubbleConversationId);
      setBubbleOpen(false);
    }
  }, [bubbleConversationId, bubbleOpen, select, setBubbleOpen]);

  const selected = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  const liveCall = useMemo(() => {
    if (!selected) return null;
    return (
      Object.values(activeCalls).find(
        (r) => r.conversationId === selected.id && r.participants.length > 0
      ) ?? null
    );
  }, [activeCalls, selected]);

  // If the selected conversation disappears (left / removed), clear it.
  useEffect(() => {
    if (ready && selectedId && !selected) {
      const t = setTimeout(() => select(null), 600);
      return () => clearTimeout(t);
    }
  }, [ready, select, selected, selectedId]);

  const openNew = (mode: "direct" | "group") => {
    setNewMode(mode);
    setNewOpen(true);
  };

  const typers = selected ? Object.values(typing[selected.id] || {}) : [];
  const other = selected?.type === "DIRECT" ? otherMembers(selected, me.id)[0] : null;
  const onlineInGroup =
    selected?.type === "GROUP"
      ? selected.members.filter((m) => m.userId !== me.id && onlineUserIds.has(m.userId))
          .length
      : 0;

  return (
    <div className="flex h-[calc(100dvh-56px)] min-h-[480px] overflow-hidden lg:h-dvh">
      <div className="flex min-w-0 flex-1 overflow-hidden border-[#EAECF0] bg-white dark:border-white/[0.06] dark:bg-[#0F1014]">
        {/* Sidebar ------------------------------------------------------ */}
        <aside
          className={cn(
            "flex w-full shrink-0 flex-col border-r border-[#EAECF0] bg-[#FBFBFC] dark:border-white/[0.06] dark:bg-[#0D0E11] md:w-[320px] xl:w-[340px]",
            selected ? "hidden md:flex" : "flex"
          )}
        >
          <div className="flex h-14 shrink-0 items-center justify-between px-4">
            <div className="flex items-center gap-2">
              <LayeredMessagesSquare size={20} className="h-5 w-5" />
              <h1 className="text-[15px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                Chat
              </h1>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-1.5 rounded-full bg-[#B55E27] py-1.5 pl-2.5 pr-3.5 text-[12.5px] font-medium text-white shadow-subtle transition-colors hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EBA77A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New chat
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => openNew("direct")}>
                  <MessageCircle className="h-3.5 w-3.5" />
                  Message a person
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openNew("group")}>
                  <Users className="h-3.5 w-3.5" />
                  Create a group
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="min-h-0 flex-1">
            <ConversationList
              selectedId={selectedId}
              onSelect={(id) => select(id)}
              onNewChat={() => openNew("direct")}
            />
          </div>
        </aside>

        {/* Thread ------------------------------------------------------- */}
        <section
          className={cn(
            "min-w-0 flex-1 flex-col bg-[#F7F8FA] dark:bg-[#0B0C0F]",
            selected ? "flex" : "hidden md:flex"
          )}
        >
          {selected ? (
            <>
              <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[#EAECF0] bg-white px-3 dark:border-white/[0.06] dark:bg-[#0F1014] md:px-5">
                <button
                  type="button"
                  onClick={() => select(null)}
                  aria-label="Back to conversations"
                  className="rounded-full p-1.5 text-[#737987] hover:bg-[#F3F4F6] md:hidden dark:hover:bg-white/[0.06]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDetailsOpen((v) => !v)}
                  className="flex min-w-0 items-center gap-3 rounded-2xl py-1 pr-2 text-left"
                >
                  <ConversationAvatar
                    conv={selected}
                    meId={me.id}
                    size="sm"
                    online={other ? onlineUserIds.has(other.id) : undefined}
                  />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 truncate text-[14px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                      {conversationTitle(selected, me.id)}
                      {selected.isMuted && <BellOff className="h-3 w-3 text-[#9CA3AF]" />}
                    </span>
                    <span
                      className={cn(
                        "block truncate text-[11.5px]",
                        typers.length
                          ? "text-[#B55E27] dark:text-[#E29763]"
                          : "text-[#8B919E]"
                      )}
                    >
                      {typers.length
                        ? `${typers.map((t) => t.name.split(" ")[0]).join(", ")} typing…`
                        : selected.type === "DIRECT"
                        ? other && onlineUserIds.has(other.id)
                          ? "Online"
                          : conversationSubtitle(selected, me.id)
                        : `${selected.members.length} members${
                            onlineInGroup ? ` · ${onlineInGroup} online` : ""
                          }`}
                    </span>
                  </span>
                </button>
                <div className="ml-auto flex items-center gap-1">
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
                        "mr-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
                        currentCall?.roomId === liveCall.roomId
                          ? "cursor-default bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                          : "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-[#071A10] dark:hover:bg-emerald-400"
                      )}
                    >
                      <Video className="h-3.5 w-3.5" />
                      {currentCall?.roomId === liveCall.roomId
                        ? "In call"
                        : `Join call · ${liveCall.participants.length}`}
                    </button>
                  ) : (
                    <>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label="Start audio call"
                            onClick={() =>
                              joinCall({
                                roomId: `conv:${selected.id}`,
                                conversationId: selected.id,
                                meetingId: null,
                                title: conversationTitle(selected, me.id),
                                initialVideo: false,
                              })
                            }
                            className="rounded-full p-2 text-[#737987] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:bg-white/[0.06] dark:hover:text-white"
                          >
                            <Phone className="h-4 w-4" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="text-[12px]">
                          Audio call
                        </TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label="Start video call"
                            onClick={() =>
                              joinCall({
                                roomId: `conv:${selected.id}`,
                                conversationId: selected.id,
                                meetingId: null,
                                title: conversationTitle(selected, me.id),
                                initialVideo: true,
                              })
                            }
                            className="rounded-full p-2 text-[#737987] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:bg-white/[0.06] dark:hover:text-white"
                          >
                            <Video className="h-4 w-4" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="text-[12px]">
                          Video call
                        </TooltipContent>
                      </Tooltip>
                    </>
                  )}
                  {other && <PokeButton userId={other.id} name={other.name} />}
                  {selected.type === "GROUP" && (
                    <PokeButton
                      conversationId={selected.id}
                      name={selected.name ?? "the group"}
                    />
                  )}
                  {selected.type === "GROUP" && (
                    <div className="mr-1 hidden -space-x-2 lg:flex">
                      {selected.members.slice(0, 4).map((m) => (
                        <span
                          key={m.userId}
                          className="h-7 w-7 overflow-hidden rounded-full border-2 border-white dark:border-[#0F1014]"
                        >
                          <ConversationAvatarMini name={m.user.name} url={m.user.avatarUrl} id={m.userId} />
                        </span>
                      ))}
                    </div>
                  )}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => setDetailsOpen((v) => !v)}
                        aria-label="Toggle details"
                        aria-pressed={detailsOpen}
                        className={cn(
                          "rounded-full p-2 transition-colors",
                          detailsOpen
                            ? "bg-[#FBF2EC] text-[#B55E27] dark:bg-[#2A1E17] dark:text-[#E29763]"
                            : "text-[#737987] hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:bg-white/[0.06] dark:hover:text-white"
                        )}
                      >
                        <PanelRight className="h-4 w-4" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="text-[12px]">
                      {selected.type === "GROUP" ? "Group details" : "Details"}
                    </TooltipContent>
                  </Tooltip>
                </div>
              </header>
              <div className="min-h-0 flex-1">
                <MessageThread conversation={selected} onExit={() => select(null)} />
              </div>
            </>
          ) : (
            <EmptyThread
              hasConversations={conversations.length > 0}
              onNew={openNew}
            />
          )}
        </section>

        {/* Details ------------------------------------------------------ */}
        {selected && detailsOpen && (
          <aside className="fixed inset-y-0 right-0 z-40 w-[320px] max-w-full border-l border-[#EAECF0] bg-white shadow-2xl dark:border-white/[0.06] dark:bg-[#0F1014] xl:static xl:z-auto xl:shadow-none">
            <ConversationDetails
              conversation={selected}
              onClose={() => setDetailsOpen(false)}
              onOpenConversation={(id) => select(id)}
            />
          </aside>
        )}
      </div>

      <NewChatDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        initialMode={newMode}
        onCreated={(id) => select(id)}
      />
    </div>
  );
}

function ConversationAvatarMini({
  name,
  url,
  id,
}: {
  name: string;
  url: string | null;
  id: string;
}) {
  return <UserAvatar name={name} avatarUrl={url} seed={id} size="lg" className="h-full w-full border-0" />;
}

function EmptyThread({
  hasConversations,
  onNew,
}: {
  hasConversations: boolean;
  onNew: (mode: "direct" | "group") => void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <div className="relative mb-6 h-24 w-36" aria-hidden>
        <span className="absolute left-0 top-2 h-12 w-24 rounded-[18px] rounded-bl-[6px] border border-[#ECEEF2] bg-white shadow-sm dark:border-white/[0.06] dark:bg-[#1A1C22]">
          <span className="absolute left-3 top-3.5 h-1.5 w-14 rounded-full bg-[#E5E7EB] dark:bg-white/[0.1]" />
          <span className="absolute left-3 top-[26px] h-1.5 w-9 rounded-full bg-[#E5E7EB] dark:bg-white/[0.07]" />
        </span>
        <span className="absolute bottom-0 right-0 h-11 w-24 rounded-[18px] rounded-br-[6px] bg-[#B55E27] shadow-sm dark:bg-[#E29763]">
          <span className="absolute left-3 top-3.5 h-1.5 w-14 rounded-full bg-white/50 dark:bg-[#1A120C]/30" />
          <span className="absolute left-3 top-[25px] h-1.5 w-8 rounded-full bg-white/35 dark:bg-[#1A120C]/20" />
        </span>
      </div>
      <h2 className="text-[17px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
        {hasConversations ? "Pick a conversation" : "Talk to your team"}
      </h2>
      <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-[#6B7280] dark:text-[#8B919E]">
        {hasConversations
          ? "Choose a chat on the left, or start a new one with a teammate or group."
          : "Send a direct message to anyone in the workspace, or create a group for a project, team, or quick huddle."}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => onNew("direct")}
          className="flex items-center gap-1.5 rounded-full bg-[#B55E27] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C]"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          Message someone
        </button>
        <button
          type="button"
          onClick={() => onNew("group")}
          className="flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-4 py-2 text-[13px] font-medium text-[#20232B] hover:bg-[#F7F8FA] dark:border-white/[0.09] dark:bg-[#15171C] dark:text-[#E6E8EE] dark:hover:bg-[#1C1F26]"
        >
          <Users className="h-3.5 w-3.5" />
          Create a group
        </button>
      </div>
    </div>
  );
}
