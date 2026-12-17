"use client";

import {
  Fragment,
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  ArrowDown,
  CalendarClock,
  Check,
  CheckCheck,
  CornerUpLeft,
  Download,
  ImagePlus,
  Loader2,
  Paperclip,
  Phone,
  PhoneOff,
  Pin,
  SendHorizontal,
  Video,
  VideoOff,
  X,
} from "@/components/icons";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useChat } from "@/components/chat/chat-provider";
import {
  CommentPopCulturePicker,
  CommentReactionsBar,
} from "@/components/tasks/comment-pop-culture";
import { RichMessageText } from "@/components/chat/rich-text";
import { MeetingCard, ScheduleMeetingDialog } from "@/components/chat/meeting-card";
import { MessageMoreMenu, ReactionPickerButton } from "@/components/chat/message-actions";
import { PinnedBar } from "@/components/chat/pinned-bar";
import { FileViewer } from "@/components/chat/file-viewer";
import { SharedPostCard } from "@/components/chat/shared-post-card";
import { FileKindIcon, getFileKind } from "@/components/chat/file-kind";
import {
  PersonAvatar,
  conversationTitle,
  extractMediaTokens,
  feedPostHref,
  formatBytes,
  parseSharedPost,
  messagePreview,
  type ChatMediaToken,
  formatDayDivider,
  formatMessageTime,
  shouldGroupWith,
} from "@/components/chat/chat-utils";
import {
  formatCallDurationShort,
  parseCallLogToken,
  type CallLogPayload,
} from "@/lib/chat/call-log";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type {
  CallRoomSummaryDTO,
  ChatAttachmentDTO,
  ChatConversationDTO,
  ChatMessageDTO,
  ChatUser,
} from "@/lib/chat/types";

const EMOJI_ONLY_RE = /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\s){1,12}$/u;

function isEmojiOnly(text: string) {
  return !/[A-Za-z0-9]/.test(text) && EMOJI_ONLY_RE.test(text.trim());
}

/* -------------------------------------------------------------------------- */

export function MessageThread({
  conversation,
  compact = false,
  onExit,
}: {
  conversation: ChatConversationDTO;
  compact?: boolean;
  /** Close this thread (used by "Mark unread"). */
  onExit?: () => void;
}) {
  const {
    me,
    threads,
    typing,
    loadThread,
    loadOlder,
    setViewing,
    sendMessage,
    retryMessage,
    editMessage,
    deleteMessage,
    notifyTyping,
    toggleReaction,
    setMessagePinned,
    markUnreadFrom,
    focusTarget,
    openDirect,
    setBubbleConversationId,
    activeCalls,
    currentCall,
    joinCall,
  } = useChat();
  const router = useRouter();
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const conversationId = conversation.id;
  const thread = threads[conversationId];
  const items = useMemo(() => thread?.items ?? [], [thread?.items]);

  // Track only the single most recent call log message per roomId so past cards
  // can never display as "in progress" even if a previous server instance crashed mid-call.
  const latestCallMsgIdByRoom = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of items) {
      if (item.type !== "SYSTEM") continue;
      const parsed = parseCallLogToken(item.content);
      if (parsed) map[parsed.roomId] = item.id;
    }
    return map;
  }, [items]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const prevHeightRef = useRef<number | null>(null);
  const [showJump, setShowJump] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessageDTO | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const addFilesRef = useRef<((files: File[]) => void) | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const [viewer, setViewer] = useState<{
    files: ChatAttachmentDTO[];
    index: number;
  } | null>(null);

  // Snapshot my read position when the thread opens, for the "New" divider.
  const [readMarker, setReadMarker] = useState<string | null>(null);
  useEffect(() => {
    const mine = conversation.members.find((m) => m.userId === me.id);
    setReadMarker(conversation.unreadCount > 0 ? mine?.lastReadAt ?? null : null);
    setReplyTo(null);
    setEditingId(null);
    stickToBottomRef.current = true;
    // Only when switching conversations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  useEffect(() => {
    void loadThread(conversationId);
    setViewing(conversationId, true);
    return () => setViewing(conversationId, false);
  }, [conversationId, loadThread, setViewing]);

  // Keep scroll pinned to bottom, or preserve position after loading older.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (prevHeightRef.current !== null) {
      el.scrollTop += el.scrollHeight - prevHeightRef.current;
      prevHeightRef.current = null;
      return;
    }
    if (stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    } else if (items[items.length - 1]?.senderId === me.id) {
      el.scrollTop = el.scrollHeight;
    } else {
      setShowJump(true);
    }
  }, [items, me.id]);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stickToBottomRef.current = nearBottom;
    if (nearBottom) setShowJump(false);
    if (el.scrollTop < 120 && thread?.hasMore && !thread.loadingOlder) {
      prevHeightRef.current = el.scrollHeight;
      void loadOlder(conversationId);
    }
  }, [conversationId, loadOlder, thread?.hasMore, thread?.loadingOlder]);

  // Jump to a message (search result / pinned list): load older pages until found.
  useEffect(() => {
    if (!focusTarget || focusTarget.conversationId !== conversationId) return;
    if (!thread?.loaded) return;
    const el = document.getElementById(`msg-${focusTarget.messageId}`);
    if (el) {
      stickToBottomRef.current = false;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightId(focusTarget.messageId);
      const t = setTimeout(() => setHighlightId(null), 2200);
      return () => clearTimeout(t);
    }
    if (thread.hasMore && !thread.loadingOlder) {
      stickToBottomRef.current = false;
      const sc = scrollRef.current;
      if (sc) prevHeightRef.current = sc.scrollHeight;
      void loadOlder(conversationId);
    }
  }, [focusTarget, conversationId, thread?.loaded, thread?.hasMore, thread?.loadingOlder, items, loadOlder]);

  const jumpToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setShowJump(false);
  };

  // Last own message + who has seen it.
  const lastOwn = useMemo(() => {
    for (let i = items.length - 1; i >= 0; i--) {
      const m = items[i];
      if (m.type === "SYSTEM") continue;
      if (m.senderId !== me.id) return null;
      if (!m.pending && !m.failed) return m;
    }
    return null;
  }, [items, me.id]);

  const seenBy = useMemo(() => {
    if (!lastOwn) return [];
    const t = new Date(lastOwn.createdAt).getTime();
    return conversation.members.filter(
      (m) => m.userId !== me.id && new Date(m.lastReadAt).getTime() >= t
    );
  }, [conversation.members, lastOwn, me.id]);

  const typers = Object.values(typing[conversationId] || {});
  const firstUnreadIdx = useMemo(() => {
    if (!readMarker) return -1;
    const t = new Date(readMarker).getTime();
    return items.findIndex(
      (m) =>
        m.senderId !== me.id &&
        m.type === "TEXT" &&
        new Date(m.createdAt).getTime() > t
    );
  }, [items, me.id, readMarker]);

  const startEditLast = () => {
    for (let i = items.length - 1; i >= 0; i--) {
      const m = items[i];
      if (
        m.senderId === me.id &&
        m.type === "TEXT" &&
        !m.deletedAt &&
        !m.pending &&
        m.content.trim() &&
        !/\[(gif|sticker):/.test(m.content) &&
        !parseSharedPost(m.content)?.share
      ) {
        setEditingId(m.id);
        return true;
      }
    }
    return false;
  };

  const isGroup = conversation.type === "GROUP";
  const mentionCandidates = useMemo(
    () =>
      conversation.members
        .filter((m) => m.userId !== me.id)
        .map((m) => m.user)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [conversation.members, me.id]
  );
  const mentionNames = useMemo(
    () => conversation.members.map((m) => m.user.name),
    [conversation.members]
  );
  const px = compact ? "px-3" : "px-5 lg:px-8";

  // Clicking a person (an @mention, a shared post's author) opens a DM with them,
  // in the bubble when we're in it, otherwise on the /chat page.
  const openPerson = useCallback(
    async (userId: string) => {
      if (userId === me.id) return;
      const dm = await openDirect(userId);
      if (!dm) return;
      if (compact) setBubbleConversationId(dm.id);
      else router.push(`/chat?c=${dm.id}`);
    },
    [compact, me.id, openDirect, router, setBubbleConversationId]
  );
  const openMention = useCallback(
    (name: string) => {
      const member = conversation.members.find((m) => m.user.name === name);
      if (member) void openPerson(member.userId);
    },
    [conversation.members, openPerson]
  );

  return (
    <div
      className="relative flex h-full min-h-0 flex-col"
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        addFilesRef.current?.(Array.from(e.dataTransfer.files));
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#B55E27]/60 bg-white/85 text-center backdrop-blur-sm dark:border-[#E29763]/60 dark:bg-[#0B0C0F]/85">
          <ImagePlus className="h-7 w-7 text-[#B55E27] dark:text-[#E29763]" />
          <p className="mt-2 text-[13.5px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
            Drop to attach
          </p>
          <p className="text-[12px] text-[#8B919E]">Images and files up to 100 MB</p>
        </div>
      )}
      {viewer && (
        <FileViewer
          files={viewer.files}
          index={viewer.index}
          onIndex={(index) => setViewer((v) => (v ? { ...v, index } : v))}
          onClose={() => setViewer(null)}
        />
      )}
      <PinnedBar conversationId={conversationId} compact={compact} />
      <ScheduleMeetingDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        conversationId={conversationId}
        conversationLabel={
          isGroup
            ? conversation.name ?? "this group"
            : "this conversation"
        }
      />
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className={cn("min-h-0 flex-1 overflow-y-auto py-4", px)}
      >
        {!thread?.loaded ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#B55E27] dark:text-[#E29763]" />
          </div>
        ) : (
          <div className={cn("mx-auto flex min-h-full flex-col justify-end", !compact && "max-w-[880px]")}>
            {thread.loadingOlder && (
              <div className="flex justify-center py-2">
                <Loader2 className="h-4 w-4 animate-spin text-[#9CA3AF]" />
              </div>
            )}
            {!thread.hasMore && (
              <ThreadIntro conversation={conversation} compact={compact} />
            )}

            {items.map((m, i) => {
              const prev = items[i - 1];
              const newDay =
                !prev ||
                new Date(prev.createdAt).toDateString() !==
                  new Date(m.createdAt).toDateString();
              const grouped = !newDay && shouldGroupWith(prev, m) && i !== firstUnreadIdx;
              const next = items[i + 1];
              const lastInGroup =
                !next ||
                !shouldGroupWith(m, next) ||
                new Date(next.createdAt).toDateString() !==
                  new Date(m.createdAt).toDateString();

              return (
                <Fragment key={m.clientId ?? m.id}>
                  {newDay && (
                    <div className="my-4 flex items-center gap-3">
                      <span className="h-px flex-1 bg-[#EAECF0] dark:bg-white/[0.06]" />
                      <span className="text-[11px] font-medium text-[#9CA3AF]">
                        {formatDayDivider(m.createdAt)}
                      </span>
                      <span className="h-px flex-1 bg-[#EAECF0] dark:bg-white/[0.06]" />
                    </div>
                  )}
                  {i === firstUnreadIdx && (
                    <div className="my-3 flex items-center gap-3">
                      <span className="h-px flex-1 bg-[#B55E27]/40 dark:bg-[#E29763]/40" />
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#B55E27] dark:text-[#E29763]">
                        New
                      </span>
                      <span className="h-px flex-1 bg-[#B55E27]/40 dark:bg-[#E29763]/40" />
                    </div>
                  )}
                  {m.type === "SYSTEM" ? (
                    (() => {
                      const callLog = parseCallLogToken(m.content);
                      if (callLog) {
                        return (
                          <CallHistoryCard
                            message={m}
                            callLog={callLog}
                            meId={me.id}
                            conversation={conversation}
                            liveRoom={activeCalls[callLog.roomId] ?? null}
                            isLatestForRoom={
                              latestCallMsgIdByRoom[callLog.roomId] === m.id
                            }
                            inThisCall={currentCall?.roomId === callLog.roomId}
                            onJoin={(video) =>
                              joinCall({
                                roomId: callLog.roomId,
                                conversationId: conversation.id,
                                meetingId: callLog.meetingId ?? null,
                                title:
                                  callLog.title ||
                                  conversationTitle(conversation, me.id),
                                initialVideo: video,
                              })
                            }
                          />
                        );
                      }
                      return (
                        <p className="my-2 text-center text-[11.5px] text-[#8B919E]">
                          {m.content}
                          <span className="ml-1.5 text-[#B5BAC4] dark:text-[#5D6370]">
                            {formatMessageTime(m.createdAt)}
                          </span>
                        </p>
                      );
                    })()
                  ) : (
                    <MessageRow
                      message={m}
                      mine={m.senderId === me.id}
                      grouped={grouped}
                      lastInGroup={lastInGroup}
                      showSender={isGroup}
                      compact={compact}
                      editing={editingId === m.id}
                      onReply={() => {
                        setReplyTo(m);
                        composerRef.current?.focus();
                      }}
                      onStartEdit={() => setEditingId(m.id)}
                      onCancelEdit={() => {
                        setEditingId(null);
                        composerRef.current?.focus();
                      }}
                      onSaveEdit={async (text) => {
                        setEditingId(null);
                        if (text.trim() && text.trim() !== m.content) {
                          await editMessage(m.id, text.trim());
                        }
                        composerRef.current?.focus();
                      }}
                      onDelete={() => deleteMessage(m.id)}
                      onRetry={() => m.clientId && retryMessage(conversationId, m.clientId)}
                      mentionNames={mentionNames}
                      meName={me.name}
                      onOpenPerson={openPerson}
                      onMention={openMention}
                      onOpenFile={(files, index) => setViewer({ files, index })}
                      meId={me.id}
                      highlighted={highlightId === m.id}
                      canManageMeeting={
                        m.meeting?.createdById === me.id || conversation.myRole === "ADMIN"
                      }
                      onReact={(emoji) => void toggleReaction(m, emoji)}
                      onTogglePin={() => void setMessagePinned(m.id, !m.pinnedAt)}
                      onMarkUnread={
                        m.senderId !== me.id
                          ? () => {
                              onExit?.();
                              setTimeout(() => void markUnreadFrom(conversationId, m.id), 0);
                            }
                          : undefined
                      }
                    />
                  )}
                  {lastOwn?.id === m.id && (
                    <SeenReceipt
                      isGroup={isGroup}
                      seenBy={seenBy.map((s) => s.user)}
                      total={conversation.members.length - 1}
                    />
                  )}
                </Fragment>
              );
            })}

            <div
              className={cn(
                "flex h-6 items-center gap-2 pl-1 text-[12px] text-[#8B919E] transition-opacity",
                typers.length ? "opacity-100" : "opacity-0"
              )}
              aria-live="polite"
            >
              {typers.length > 0 && (
                <>
                  <span className="flex gap-0.5">
                    {[0, 1, 2].map((d) => (
                      <span
                        key={d}
                        className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#B55E27] dark:bg-[#E29763]"
                        style={{ animationDelay: `${d * 120}ms` }}
                      />
                    ))}
                  </span>
                  {typers.length === 1
                    ? `${typers[0].name.split(" ")[0]} is typing`
                    : `${typers.length} people are typing`}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {showJump && (
        <button
          type="button"
          onClick={jumpToBottom}
          className="absolute bottom-[92px] left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#20232B] shadow-lg dark:border-white/[0.1] dark:bg-[#1A1C22] dark:text-[#E6E8EE]"
        >
          <ArrowDown className="h-3.5 w-3.5" />
          New messages
        </button>
      )}

      <Composer
        key={conversationId}
        ref={composerRef}
        conversationId={conversationId}
        addFilesRef={addFilesRef}
        onSendMedia={(token) => {
          stickToBottomRef.current = true;
          void sendMessage(conversationId, token, null);
        }}
        compact={compact}
        onScheduleMeeting={() => setScheduleOpen(true)}
        placeholder={
          isGroup
            ? `Message ${conversation.name ?? "the group"}`
            : `Message ${
                conversation.members.find((m) => m.userId !== me.id)?.user.name.split(" ")[0] ??
                ""
              }`
        }
        replyTo={replyTo}
        candidates={mentionCandidates}
        allowAll={isGroup}
        onCancelReply={() => setReplyTo(null)}
        onTyping={() => notifyTyping(conversationId)}
        onArrowUpEmpty={startEditLast}
        onSend={(text, mentions, attachments) => {
          stickToBottomRef.current = true;
          void sendMessage(conversationId, text, replyTo, mentions, attachments);
          setReplyTo(null);
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function ThreadIntro({
  conversation,
  compact,
}: {
  conversation: ChatConversationDTO;
  compact: boolean;
}) {
  const { me } = useChat();
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [conversation.avatarUrl]);

  const other = conversation.members.find((m) => m.userId !== me.id)?.user;
  if (conversation.type === "DIRECT" && other) {
    return (
      <div className={cn("mb-6 flex flex-col items-center text-center", compact ? "pt-4" : "pt-10")}>
        <PersonAvatar user={other} size="lg" />
        <p className="mt-3 text-[15px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
          {other.name}
        </p>
        {other.designation && (
          <p className="text-[12.5px] text-[#6B7280] dark:text-[#8B919E]">{other.designation}</p>
        )}
        <p className="mt-2 max-w-xs text-[12.5px] text-[#8B919E]">
          This is the start of your conversation with {other.name.split(" ")[0]}.
        </p>
      </div>
    );
  }
  const showGroupImage = Boolean(conversation.avatarUrl) && !avatarFailed;
  return (
    <div className={cn("mb-6 flex flex-col items-center text-center", compact ? "pt-4" : "pt-10")}>
      <span
        className={cn(
          "flex h-12 w-12 items-center justify-center overflow-hidden rounded-[16px] text-[15px] font-semibold text-white",
          showGroupImage && "border border-[#EAECF0] dark:border-white/[0.10]"
        )}
        style={showGroupImage ? undefined : { backgroundColor: conversation.color }}
      >
        {showGroupImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={conversation.avatarUrl!}
            alt={conversation.name || "Group avatar"}
            onError={() => setAvatarFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          (conversation.name || "G").slice(0, 1).toUpperCase()
        )}
      </span>
      <p className="mt-3 text-[15px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
        {conversation.name}
      </p>
      {conversation.description && (
        <p className="mt-1 max-w-sm text-[12.5px] text-[#6B7280] dark:text-[#8B919E]">
          {conversation.description}
        </p>
      )}
      <p className="mt-2 text-[12px] text-[#8B919E]">
        {conversation.members.length} members · the beginning of this group
      </p>
    </div>
  );
}

function SeenReceipt({
  isGroup,
  seenBy,
  total,
}: {
  isGroup: boolean;
  seenBy: { id: string; name: string; avatarUrl: string | null; designation: string | null }[];
  total: number;
}) {
  if (!isGroup) {
    return (
      <div className="mt-0.5 flex justify-end pr-1 text-[11px] text-[#9CA3AF]">
        {seenBy.length ? (
          <span className="flex items-center gap-1 text-[#B55E27] dark:text-[#E29763]">
            <CheckCheck className="h-3.5 w-3.5" /> Seen
          </span>
        ) : (
          <span className="flex items-center gap-1">
            <Check className="h-3.5 w-3.5" /> Sent
          </span>
        )}
      </div>
    );
  }
  if (!seenBy.length) {
    return (
      <div className="mt-0.5 flex justify-end pr-1 text-[11px] text-[#9CA3AF]">
        <span className="flex items-center gap-1">
          <Check className="h-3.5 w-3.5" /> Sent
        </span>
      </div>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="mt-1 flex cursor-default items-center justify-end gap-1 pr-1">
          <div className="flex -space-x-1.5">
            {seenBy.slice(0, 4).map((u) => (
              <PersonAvatar key={u.id} user={u} size="xs" />
            ))}
          </div>
          {seenBy.length > 4 && (
            <span className="text-[10.5px] text-[#9CA3AF]">+{seenBy.length - 4}</span>
          )}
          {seenBy.length === total && (
            <CheckCheck className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
          )}
        </div>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-[240px] text-[12px]">
        Seen by {seenBy.map((u) => u.name.split(" ")[0]).join(", ")}
      </TooltipContent>
    </Tooltip>
  );
}

/* -------------------------------------------------------------------------- */

function MessageRow({
  message: m,
  mine,
  grouped,
  lastInGroup,
  showSender,
  compact,
  editing,
  onReply,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  onRetry,
  mentionNames,
  meName,
  onOpenFile,
  meId,
  highlighted,
  canManageMeeting,
  onReact,
  onTogglePin,
  onMarkUnread,
  onOpenPerson,
  onMention,
}: {
  onOpenPerson: (userId: string) => void;
  onMention: (name: string) => void;
  meId: string;
  highlighted: boolean;
  canManageMeeting: boolean;
  onReact: (emoji: string) => void;
  onTogglePin: () => void;
  onMarkUnread?: () => void;
  mentionNames: string[];
  meName: string;
  onOpenFile: (images: ChatAttachmentDTO[], index: number) => void;
  message: ChatMessageDTO;
  mine: boolean;
  grouped: boolean;
  lastInGroup: boolean;
  showSender: boolean;
  compact: boolean;
  editing: boolean;
  onReply: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: (text: string) => void;
  onDelete: () => void;
  onRetry: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const deleted = Boolean(m.deletedAt);
  const { text, media } = useMemo(() => extractMediaTokens(m.content), [m.content]);
  const emojiOnly = !deleted && Boolean(text) && isEmojiOnly(text);
  const isMeeting = m.type === "MEETING" && Boolean(m.meeting);
  const sharedPost = useMemo(
    () => (deleted || isMeeting ? null : parseSharedPost(m.content)),
    [deleted, isMeeting, m.content]
  );
  // A share renders as the post itself; its note (if any) shows as a bubble below.
  const isShare = Boolean(sharedPost?.share);
  const bodyText = isShare ? sharedPost!.note : text;
  const canAct = !deleted && !m.pending && !m.failed;

  const bubbleRadius = mine
    ? cn("rounded-[18px]", grouped && "rounded-tr-[6px]", !lastInGroup && "rounded-br-[6px]")
    : cn("rounded-[18px]", grouped && "rounded-tl-[6px]", !lastInGroup && "rounded-bl-[6px]");

  return (
    <div
      id={`msg-${m.id}`}
      className={cn(
        "group/msg relative -mx-2 flex gap-2.5 rounded-2xl px-2 transition-colors duration-700",
        mine ? "flex-row-reverse" : "flex-row",
        grouped ? "mt-1.5" : "mt-4",
        highlighted && "bg-[#FBF2EC] dark:bg-[#2A1E17]"
      )}
    >
      {!mine && (
        <div className={cn("shrink-0", compact ? "w-7" : "w-8")}>
          {!grouped && <PersonAvatar user={m.sender} size={compact ? "xs" : "sm"} />}
        </div>
      )}

      <div
        className={cn(
          "flex min-w-0 flex-col",
          mine ? "items-end" : "items-start",
          compact ? "max-w-[82%]" : "max-w-[72%]"
        )}
      >
        {!grouped && (
          <div
            className={cn(
              "mb-1 flex items-baseline gap-2 px-1 text-[11.5px]",
              mine && "flex-row-reverse"
            )}
          >
            {!mine && showSender && (
              <span className="font-semibold text-[#20232B] dark:text-[#E6E8EE]">
                {m.sender.name}
              </span>
            )}
            <span className="text-[#9CA3AF]">{formatMessageTime(m.createdAt)}</span>
          </div>
        )}

        {m.pinnedAt && !deleted && (
          <span
            className={cn(
              "mb-1 flex items-center gap-1 px-1 text-[10.5px] font-medium text-[#B55E27] dark:text-[#E29763]",
              mine && "self-end"
            )}
          >
            <Pin className="h-3 w-3 rotate-45" />
            Pinned{m.pinnedBy ? ` by ${m.pinnedBy.id === meId ? "you" : m.pinnedBy.name.split(" ")[0]}` : ""}
          </span>
        )}

        {m.replyTo && !deleted && (
          <div
            className={cn(
              "mb-1 max-w-full rounded-xl border border-[#EAECF0] bg-[#F5F6F8] px-2.5 py-1.5 text-[12px] dark:border-white/[0.06] dark:bg-white/[0.04]",
              mine && "self-end"
            )}
          >
            <span className="flex items-center gap-1 font-medium text-[#525866] dark:text-[#AEB4C0]">
              <CornerUpLeft className="h-3 w-3 text-[#B55E27] dark:text-[#E29763]" />
              {m.replyTo.sender.name}
            </span>
            <span className="line-clamp-2 text-[#6B7280] dark:text-[#8B919E]">
              {m.replyTo.deletedAt
                ? "Message deleted"
                : parseSharedPost(m.replyTo.content)?.share
                ? "Shared a post"
                : extractMediaTokens(m.replyTo.content).text || "Attachment"}
            </span>
          </div>
        )}

        {editing ? (
          <InlineEditor initial={m.content} onCancel={onCancelEdit} onSave={onSaveEdit} />
        ) : deleted ? (
          <div
            className={cn(
              "border border-dashed border-[#D5D9E2] px-3.5 py-2 text-[13px] italic text-[#9CA3AF] dark:border-white/[0.1]",
              bubbleRadius
            )}
          >
            Message deleted
          </div>
        ) : isMeeting ? (
          <MeetingCard meeting={m.meeting!} canManage={canManageMeeting} compact={compact} />
        ) : (
          <>
            {isShare && (
              <SharedPostCard
                postId={sharedPost!.postId}
                sharer={m.sender}
                mine={mine}
                meId={meId}
                compact={compact}
                pending={m.pending}
                onOpenFile={onOpenFile}
                onOpenPerson={onOpenPerson}
              />
            )}
            {!isShare && media.length > 0 && <MediaTokens media={media} pending={m.pending} />}
            {m.attachments.length > 0 && (
              <AttachmentBlock
                attachments={m.attachments}
                mine={mine}
                pending={m.pending}
                onOpenFile={onOpenFile}
              />
            )}
            {bodyText &&
              (emojiOnly && !isShare ? (
                <div className={cn("px-1 text-[34px] leading-tight", m.pending && "opacity-60")}>
                  {text}
                </div>
              ) : (
                <div
                  className={cn(
                    "whitespace-pre-wrap break-words px-3.5 py-2 text-[13.5px] leading-[1.45]",
                    bubbleRadius,
                    (isShare || media.length > 0 || m.attachments.length > 0) && "mt-1.5",
                    mine
                      ? "bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#1A120C]"
                      : "border border-[#ECEEF2] bg-white text-[#20232B] dark:border-white/[0.06] dark:bg-[#1A1C22] dark:text-[#E6E8EE]",
                    m.pending && "opacity-70",
                    m.failed && "ring-1 ring-red-400"
                  )}
                >
                  <RichMessageText
                    text={bodyText}
                    mine={mine}
                    mentionNames={mentionNames}
                    meName={meName}
                    onMention={onMention}
                  />
                  {m.editedAt && (
                    <span
                      className={cn(
                        "ml-1.5 text-[10.5px]",
                        mine ? "text-white/70 dark:text-[#1A120C]/60" : "text-[#9CA3AF]"
                      )}
                    >
                      (edited)
                    </span>
                  )}
                </div>
              ))}
            {sharedPost && !isShare && (
              <div className="mt-1.5 max-w-full">
                <SharedPostCard
                  postId={sharedPost.postId}
                  mine={mine}
                  meId={meId}
                  compact={compact}
                  pending={m.pending}
                  onOpenFile={onOpenFile}
                  onOpenPerson={onOpenPerson}
                />
              </div>
            )}
          </>
        )}

        {m.failed && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-1 flex items-center gap-1 text-[11px] font-medium text-red-500 hover:underline"
          >
            <AlertCircle className="h-3 w-3" /> Not sent · Tap to retry
          </button>
        )}

        {!deleted && m.reactions.length > 0 && (
          <div className={cn("-mt-1", mine && "flex justify-end")}>
            <CommentReactionsBar
              reactions={m.reactions}
              currentUserId={meId}
              onToggleReaction={onReact}
            />
          </div>
        )}
      </div>

      {canAct && !editing && (
        <div
          className={cn(
            "flex items-center self-center rounded-full border border-[#EAECF0] bg-white shadow-sm transition-opacity dark:border-white/[0.08] dark:bg-[#1A1C22]",
            menuOpen
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none opacity-0 group-hover/msg:pointer-events-auto group-hover/msg:opacity-100 group-focus-within/msg:pointer-events-auto group-focus-within/msg:opacity-100",
            grouped ? "" : "mt-5"
          )}
        >
          <ReactionPickerButton onPick={onReact} onOpenChange={setMenuOpen} />
          <ActionButton label="Reply" onClick={onReply}>
            <CornerUpLeft className="h-3.5 w-3.5" />
          </ActionButton>
          <MessageMoreMenu
            pinned={Boolean(m.pinnedAt)}
            canCopy={Boolean(text) && !isMeeting}
            canEdit={mine && Boolean(text) && media.length === 0 && !isMeeting && !isShare}
            canDelete={mine && !isMeeting}
            canMarkUnread={Boolean(onMarkUnread)}
            onPin={onTogglePin}
            onMarkUnread={() => onMarkUnread?.()}
            onCopy={() => {
              navigator.clipboard
                .writeText(
                  isShare
                    ? `${window.location.origin}${feedPostHref(sharedPost!.postId)}`
                    : m.content
                )
                .then(() => toast.success("Copied"))
                .catch(() => {});
            }}
            onEdit={onStartEdit}
            onDelete={onDelete}
            onOpenChange={setMenuOpen}
          />
        </div>
      )}
    </div>
  );
}

function ActionButton({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={onClick}
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-full transition-colors",
            danger
              ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300"
              : "text-[#737987] hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:bg-white/[0.06] dark:hover:text-[#ECEEF2]"
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent className="text-[12px]">{label}</TooltipContent>
    </Tooltip>
  );
}

function InlineEditor({
  initial,
  onCancel,
  onSave,
}: {
  initial: string;
  onCancel: () => void;
  onSave: (text: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, []);
  return (
    <div className="w-[min(420px,100%)] rounded-2xl border border-[#B55E27]/40 bg-white p-2 dark:border-[#E29763]/40 dark:bg-[#1A1C22]">
      <textarea
        ref={ref}
        value={value}
        rows={1}
        onChange={(e) => {
          setValue(e.target.value);
          e.target.style.height = "auto";
          e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSave(value);
          }
        }}
        className="w-full resize-none bg-transparent px-1.5 py-1 text-[13.5px] text-[#20232B] focus:outline-none dark:text-[#E6E8EE]"
      />
      <div className="flex items-center justify-end gap-2 pt-1 text-[11.5px]">
        <span className="mr-auto pl-1 text-[#9CA3AF]">Esc to cancel · Enter to save</span>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full px-3 py-1 text-[#525866] hover:bg-[#F3F4F6] dark:text-[#AEB4C0] dark:hover:bg-white/[0.06]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onSave(value)}
          className="rounded-full bg-[#B55E27] px-3 py-1 font-medium text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C]"
        >
          Save
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

interface ComposerProps {
  compact: boolean;
  placeholder: string;
  replyTo: ChatMessageDTO | null;
  onCancelReply: () => void;
  onTyping: () => void;
  onArrowUpEmpty: () => boolean;
  candidates: ChatUser[];
  allowAll: boolean;
  conversationId: string;
  onScheduleMeeting: () => void;
  addFilesRef: React.MutableRefObject<((files: File[]) => void) | null>;
  onSendMedia: (token: string) => void;
  onSend: (
    text: string,
    mentions: { ids: string[]; all: boolean },
    attachments: ChatAttachmentDTO[]
  ) => void;
}

interface PendingUpload {
  localId: string;
  file: File;
  previewUrl: string | null;
  status: "uploading" | "done" | "error";
  error?: string;
  dto?: ChatAttachmentDTO;
}

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_FILES_PER_MESSAGE = 10;

const MENTION_TRIGGER_RE = /(^|\s)@([^\s@]{0,30})$/;

const Composer = forwardRef<HTMLTextAreaElement, ComposerProps>(function Composer(
  {
    compact,
    placeholder,
    replyTo,
    onCancelReply,
    onTyping,
    onArrowUpEmpty,
    candidates,
    allowAll,
    conversationId,
    onScheduleMeeting,
    addFilesRef,
    onSendMedia,
    onSend,
  },
  ref
) {
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const uploadsRef = useRef(uploads);
  uploadsRef.current = uploads;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const patchUpload = (localId: string, patch: Partial<PendingUpload>) =>
    setUploads((list) => list.map((u) => (u.localId === localId ? { ...u, ...patch } : u)));

  const uploadOne = async (item: PendingUpload) => {
    const form = new FormData();
    form.append("file", item.file);
    try {
      const res = await fetch(`/api/chat/conversations/${conversationId}/attachments`, {
        method: "POST",
        body: form,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data) {
        patchUpload(item.localId, { status: "error", error: json?.error || "Upload failed" });
        return;
      }
      // Removed while uploading → discard on the server too.
      if (!uploadsRef.current.some((u) => u.localId === item.localId)) {
        fetch(`/api/chat/attachments/${json.data.id}`, { method: "DELETE" }).catch(() => {});
        return;
      }
      patchUpload(item.localId, { status: "done", dto: json.data });
    } catch {
      patchUpload(item.localId, { status: "error", error: "Network error" });
    }
  };

  const addFiles = (files: File[]) => {
    const room = MAX_FILES_PER_MESSAGE - uploadsRef.current.length;
    if (room <= 0) {
      toast.error(`Up to ${MAX_FILES_PER_MESSAGE} files per message`);
      return;
    }
    const accepted: PendingUpload[] = [];
    for (const file of files.slice(0, room)) {
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(`${file.name} is over 100 MB`);
        continue;
      }
      accepted.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl:
          file.type.startsWith("image/")
            ? URL.createObjectURL(file)
            : null,
        status: "uploading",
      });
    }
    if (files.length > room) toast.error(`Only ${MAX_FILES_PER_MESSAGE} files per message`);
    if (!accepted.length) return;
    setUploads((list) => [...list, ...accepted]);
    accepted.forEach((u) => void uploadOne(u));
    innerRef.current?.focus();
  };
  addFilesRef.current = addFiles;

  const removeUpload = (localId: string) => {
    const u = uploadsRef.current.find((x) => x.localId === localId);
    if (u?.previewUrl) URL.revokeObjectURL(u.previewUrl);
    if (u?.dto) fetch(`/api/chat/attachments/${u.dto.id}`, { method: "DELETE" }).catch(() => {});
    setUploads((list) => list.filter((x) => x.localId !== localId));
  };

  useEffect(
    () => () => {
      for (const u of uploadsRef.current) if (u.previewUrl) URL.revokeObjectURL(u.previewUrl);
    },
    []
  );

  const uploading = uploads.some((u) => u.status === "uploading");
  const readyAttachments = uploads.filter((u) => u.status === "done" && u.dto);
  const [value, setValue] = useState("");
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const pickedRef = useRef<Map<string, string>>(new Map()); // name -> userId
  const innerRef = useRef<HTMLTextAreaElement | null>(null);

  const setRefs = (el: HTMLTextAreaElement | null) => {
    innerRef.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };

  const resize = () => {
    const el = innerRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, compact ? 120 : 168)}px`;
  };

  useEffect(() => {
    if (replyTo) innerRef.current?.focus();
  }, [replyTo]);

  useEffect(() => {
    innerRef.current?.focus();
  }, []);

  type Option = { kind: "user"; user: ChatUser } | { kind: "all" };
  const options = useMemo<Option[]>(() => {
    if (!mention) return [];
    const q = mention.query.toLowerCase();
    const users = candidates
      .filter(
        (u) =>
          !q ||
          u.name.toLowerCase().startsWith(q) ||
          u.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q))
      )
      .slice(0, 8)
      .map((user) => ({ kind: "user" as const, user }));
    const all: Option[] = allowAll && "all".startsWith(q) ? [{ kind: "all" }] : [];
    return [...users, ...all];
  }, [allowAll, candidates, mention]);

  const detectMention = (text: string, caret: number) => {
    const m = MENTION_TRIGGER_RE.exec(text.slice(0, caret));
    if (m) {
      setMention({ start: caret - m[2].length - 1, query: m[2] });
      setMentionIdx(0);
    } else {
      setMention(null);
    }
  };

  const pickMention = (opt: Option) => {
    const el = innerRef.current;
    if (!mention || !el) return;
    const label = opt.kind === "all" ? "all" : opt.user.name;
    if (opt.kind === "user") pickedRef.current.set(opt.user.name, opt.user.id);
    const caret = el.selectionStart ?? value.length;
    const insert = `@${label} `;
    const next = value.slice(0, mention.start) + insert + value.slice(caret);
    const pos = mention.start + insert.length;
    setValue(next);
    setMention(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos, pos);
      resize();
    });
  };

  const submit = () => {
    const text = value.trim();
    if (uploading) {
      toast("Hang on — still uploading");
      return;
    }
    const attachments = readyAttachments.map((u) => u.dto!);
    if (!text && attachments.length === 0) return;
    // Mentions count only if their @Name is still in the text.
    const ids = new Set<string>();
    for (const [name, id] of pickedRef.current) {
      if (text.includes(`@${name}`)) ids.add(id);
    }
    // Also catch names typed out by hand.
    for (const u of candidates) {
      if (text.includes(`@${u.name}`)) ids.add(u.id);
    }
    const all = allowAll && /(^|\s)@all\b/.test(text);
    onSend(text, { ids: Array.from(ids), all }, attachments);
    for (const u of uploadsRef.current) if (u.previewUrl) URL.revokeObjectURL(u.previewUrl);
    setUploads([]);
    setValue("");
    setMention(null);
    pickedRef.current.clear();
    requestAnimationFrame(resize);
  };

  const insertEmoji = (emoji: string) => {
    const el = innerRef.current;
    if (!el) {
      setValue((v) => v + emoji);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + emoji + value.slice(end);
    setValue(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + emoji.length, start + emoji.length);
      resize();
    });
  };

  return (
    <div className={cn("shrink-0 pb-3 pt-1", compact ? "px-3" : "px-5 lg:px-8")}>
      <div className={cn("mx-auto", !compact && "max-w-[880px]")}>
        {replyTo && (
          <div className="mb-1.5 flex items-start gap-2 rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] px-3 py-2 dark:border-white/[0.06] dark:bg-white/[0.03]">
            <CornerUpLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B55E27] dark:text-[#E29763]" />
            <div className="min-w-0 flex-1 text-[12px]">
              <span className="font-medium text-[#20232B] dark:text-[#E6E8EE]">
                Replying to {replyTo.sender.name}
              </span>
              <p className="truncate text-[#6B7280] dark:text-[#8B919E]">
                {messagePreview(replyTo, 140)}
              </p>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              aria-label="Cancel reply"
              className="rounded-full p-0.5 text-[#9CA3AF] hover:bg-[#EAECF0] hover:text-[#20232B] dark:hover:bg-white/[0.08] dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {uploads.length > 0 && (
          <div className="mb-1.5 flex gap-2 overflow-x-auto pb-1">
            {uploads.map((u) => (
              <div
                key={u.localId}
                className={cn(
                  "group/up relative shrink-0 overflow-hidden rounded-xl border bg-white dark:bg-[#15171C]",
                  u.status === "error"
                    ? "border-red-300 dark:border-red-500/40"
                    : "border-[#EAECF0] dark:border-white/[0.08]"
                )}
                title={u.error || u.file.name}
              >
                {u.previewUrl ? (
                  <img src={u.previewUrl} alt={u.file.name} className="h-16 w-16 object-cover" />
                ) : (
                  <div className="flex h-16 w-44 items-center gap-2 px-2.5">
                    <FileKindIcon kind={getFileKind(u.file.name, u.file.type)} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] font-medium text-[#20232B] dark:text-[#E6E8EE]">
                        {u.file.name}
                      </span>
                      <span className="block text-[11px] text-[#8B919E]">
                        {u.status === "error" ? u.error : formatBytes(u.file.size)}
                      </span>
                    </span>
                  </div>
                )}
                {u.status === "uploading" && (
                  <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-black/50">
                    <Loader2 className="h-4 w-4 animate-spin text-[#B55E27] dark:text-[#E29763]" />
                  </div>
                )}
                {u.status === "error" && u.previewUrl && (
                  <div className="absolute inset-0 flex items-center justify-center bg-red-500/40">
                    <AlertCircle className="h-4 w-4 text-white" />
                  </div>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${u.file.name}`}
                  onClick={() => removeUpload(u.localId)}
                  className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white opacity-90 transition-opacity hover:bg-black/80"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="relative">
        {mention && options.length > 0 && (
          <div
            role="listbox"
            aria-label="Mention someone"
            className="absolute bottom-full left-0 z-20 mb-2 w-[min(300px,100%)] overflow-hidden rounded-2xl border border-[#EAECF0] bg-white p-1 shadow-xl dark:border-white/[0.08] dark:bg-[#1A1C22]"
          >
            <p className="px-2.5 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
              Mention
            </p>
            {options.map((opt, i) => (
              <button
                key={opt.kind === "all" ? "__all" : opt.user.id}
                type="button"
                role="option"
                aria-selected={i === mentionIdx}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickMention(opt);
                }}
                onMouseEnter={() => setMentionIdx(i)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left",
                  i === mentionIdx
                    ? "bg-[#FBF2EC] dark:bg-[#2A1E17]"
                    : "hover:bg-[#F5F6F8] dark:hover:bg-white/[0.04]"
                )}
              >
                {opt.kind === "all" ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FBF2EC] text-[11px] font-bold text-[#B55E27] dark:bg-[#2A1E17] dark:text-[#E29763]">
                    @
                  </span>
                ) : (
                  <PersonAvatar user={opt.user} size="xs" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-[#20232B] dark:text-[#E6E8EE]">
                    {opt.kind === "all" ? "all" : opt.user.name}
                  </span>
                  <span className="block truncate text-[11px] text-[#8B919E]">
                    {opt.kind === "all"
                      ? "Notify everyone in this group"
                      : opt.user.designation || "Member"}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="dm-well flex items-end gap-1 rounded-[22px] border border-[#E2E6EE] bg-white py-1.5 pl-1.5 pr-1.5 shadow-subtle transition-colors focus-within:border-[#B55E27] focus-within:ring-2 focus-within:ring-[#B55E27]/12 dark:border-white/[0.08] dark:bg-[#15171C] dark:focus-within:border-[#E29763]/60 dark:focus-within:ring-[#E29763]/15">
          <div className="flex shrink-0 items-center">
            <CommentPopCulturePicker
              iconOnly
              onInsertEmoji={insertEmoji}
              onInsertGif={(gif) => onSendMedia(`[gif:${gif.url}|${gif.label}]`)}
              onInsertSticker={(st) => onSendMedia(`[sticker:${st.url}|${st.label}]`)}
            />
          </div>
          <button
            type="button"
            aria-label="Attach files or images"
            title="Attach files or images"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#8B919E] transition-colors hover:bg-[#F3F4F6] hover:text-[#B55E27] dark:hover:bg-white/[0.06] dark:hover:text-[#E29763]"
          >
            <Paperclip className="h-[17px] w-[17px]" />
          </button>
          <button
            type="button"
            aria-label="Schedule a meeting"
            title="Schedule a meeting"
            onClick={onScheduleMeeting}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#8B919E] transition-colors hover:bg-[#F3F4F6] hover:text-[#B55E27] dark:hover:bg-white/[0.06] dark:hover:text-[#E29763]"
          >
            <CalendarClock className="h-[17px] w-[17px]" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(Array.from(e.target.files));
              e.target.value = "";
            }}
          />
          <textarea
            ref={setRefs}
            value={value}
            rows={1}
            placeholder={placeholder}
            aria-label="Message"
            onChange={(e) => {
              setValue(e.target.value);
              resize();
              detectMention(e.target.value, e.target.selectionStart ?? e.target.value.length);
              if (e.target.value.trim()) onTyping();
            }}
            onClick={(e) =>
              detectMention(e.currentTarget.value, e.currentTarget.selectionStart ?? 0)
            }
            onBlur={() => setTimeout(() => setMention(null), 150)}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files || []);
              if (files.length) {
                e.preventDefault();
                addFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (mention && options.length) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setMentionIdx((i) => (i + 1) % options.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setMentionIdx((i) => (i - 1 + options.length) % options.length);
                  return;
                }
                if ((e.key === "Enter" || e.key === "Tab") && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  pickMention(options[Math.min(mentionIdx, options.length - 1)]);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setMention(null);
                  return;
                }
              }
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              } else if (e.key === "Escape" && replyTo) {
                onCancelReply();
              } else if (e.key === "ArrowUp" && !value) {
                if (onArrowUpEmpty()) e.preventDefault();
              }
            }}
            className="max-h-[168px] min-h-[32px] flex-1 resize-none bg-transparent py-1.5 text-[13.5px] leading-[1.45] text-[#20232B] placeholder:text-[#9CA3AF] focus:outline-none dark:text-[#E6E8EE]"
          />
          <button
            type="button"
            onClick={submit}
            disabled={uploading || (!value.trim() && readyAttachments.length === 0)}
            aria-label="Send message"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#B55E27] text-white transition-all hover:bg-[#9E4F1E] disabled:bg-[#EEF0F4] disabled:text-[#B5BAC4] dark:bg-[#E29763] dark:text-[#1A120C] dark:disabled:bg-white/[0.05] dark:disabled:text-[#4B505C]"
          >
            <SendHorizontal className="h-4 w-4" />
          </button>
        </div>
        </div>
      </div>
    </div>
  );
});

/* -------------------------------------------------------------------------- */

function MediaTokens({ media, pending }: { media: ChatMediaToken[]; pending?: boolean }) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", pending && "opacity-70")}>
      {media.map((m, i) =>
        m.kind === "sticker" ? (
          <img
            key={`${m.url}-${i}`}
            src={m.url}
            alt={m.label}
            title={m.label}
            loading="lazy"
            className="h-28 w-auto max-w-[160px] object-contain"
          />
        ) : (
          <img
            key={`${m.url}-${i}`}
            src={m.url}
            alt={m.label}
            title={m.label}
            loading="lazy"
            className="max-h-[220px] w-auto max-w-[260px] rounded-2xl border border-[#EAECF0] object-cover dark:border-white/[0.06]"
          />
        )
      )}
    </div>
  );
}

function AttachmentBlock({
  attachments,
  mine,
  pending,
  onOpenFile,
}: {
  attachments: ChatAttachmentDTO[];
  mine: boolean;
  pending?: boolean;
  onOpenFile: (files: ChatAttachmentDTO[], index: number) => void;
}) {
  const images = attachments.filter(
    (a) => a.mimeType.startsWith("image/")
  );
  const files = attachments.filter((a) => !images.includes(a));
  // Viewer order: images first, then files (matches what's on screen).
  const ordered = [...images, ...files];
  const single = images.length === 1;
  const open = (a: ChatAttachmentDTO) => {
    if (!pending) onOpenFile(ordered, ordered.indexOf(a));
  };

  return (
    <div className={cn("flex flex-col gap-2", mine ? "items-end" : "items-start", pending && "opacity-70")}>
      {images.length > 0 &&
        (single ? (
          (() => {
            const isSvg =
              images[0].mimeType.toLowerCase().includes("svg") ||
              images[0].fileName.toLowerCase().endsWith(".svg");
            return (
              <button
                type="button"
                onClick={() => open(images[0])}
                className="group/img relative block w-fit max-w-[min(420px,100%)] overflow-hidden rounded-2xl border border-[#EAECF0]/80 bg-[#EEF0F4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/50 dark:border-white/[0.08] dark:bg-white/[0.04]"
                aria-label={`Open ${images[0].fileName}`}
              >
                <img
                  src={images[0].url}
                  alt={images[0].fileName}
                  loading="lazy"
                  className={cn(
                    "block object-contain transition-transform duration-200 group-hover/img:scale-[1.02]",
                    isSvg
                      ? "h-56 w-56 max-h-[320px] max-w-full p-3"
                      : "h-auto max-h-[320px] w-auto max-w-full"
                  )}
                />
              </button>
            );
          })()
        ) : (
          <div
            className={cn(
              "grid w-fit gap-1 overflow-hidden rounded-2xl",
              images.length === 2 || images.length === 4 ? "grid-cols-2" : "grid-cols-3"
            )}
          >
            {images.map((img) => {
              const isSvg =
                img.mimeType.toLowerCase().includes("svg") ||
                img.fileName.toLowerCase().endsWith(".svg");
              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => open(img)}
                  className="group/img relative block overflow-hidden bg-[#EEF0F4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/50 dark:bg-white/[0.04]"
                  aria-label={`Open ${img.fileName}`}
                >
                  <img
                    src={img.url}
                    alt={img.fileName}
                    loading="lazy"
                    className={cn(
                      "block h-[120px] w-[120px] transition-transform duration-200 group-hover/img:scale-[1.02]",
                      isSvg ? "object-contain p-2" : "object-cover"
                    )}
                  />
                </button>
              );
            })}
          </div>
        ))}
      {files.map((f) => {
        const kind = getFileKind(f.fileName, f.mimeType);
        return (
          <div
            key={f.id}
            className="group/file flex w-[300px] max-w-full items-center gap-3 rounded-2xl border border-[#EAECF0] bg-white py-2.5 pl-2.5 pr-1.5 transition-colors hover:border-[#B55E27]/40 dark:border-white/[0.07] dark:bg-[#1A1C22] dark:hover:border-[#E29763]/40"
          >
            <button
              type="button"
              onClick={() => open(f)}
              disabled={pending}
              className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
              aria-label={kind.preview ? `Preview ${f.fileName}` : `Open ${f.fileName}`}
            >
              <FileKindIcon kind={kind} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-[#20232B] dark:text-[#E6E8EE]">
                  {f.fileName}
                </span>
                <span className="block text-[11.5px] text-[#8B919E]">
                  {kind.label} · {formatBytes(f.fileSize)}
                  {kind.preview && (
                    <span className="text-[#B55E27] opacity-0 transition-opacity group-hover/file:opacity-100 dark:text-[#E29763]">
                      {" "}
                      · Preview
                    </span>
                  )}
                </span>
              </span>
            </button>
            <a
              href={pending ? undefined : `${f.url}?download=1`}
              aria-label={`Download ${f.fileName}`}
              title="Download"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9CA3AF] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:hover:bg-white/[0.06] dark:hover:text-white"
            >
              <Download className="h-4 w-4" />
            </a>
          </div>
        );
      })}
    </div>
  );
}

function CallHistoryCard({
  message,
  callLog,
  meId,
  conversation,
  liveRoom,
  isLatestForRoom,
  inThisCall,
  onJoin,
}: {
  message: ChatMessageDTO;
  callLog: CallLogPayload;
  meId: string;
  conversation: ChatConversationDTO;
  liveRoom: CallRoomSummaryDTO | null;
  isLatestForRoom: boolean;
  inThisCall: boolean;
  onJoin: (video: boolean) => void;
}) {
  const isVideo = callLog.mode === "video";
  const isCaller = message.senderId === meId;
  const callerFirst = message.sender.name.split(" ")[0] || "Someone";
  const ageMs = Date.now() - new Date(message.createdAt).getTime();
  // Only the single latest call message for this room with status === "live" can show as in-progress.
  const isLive =
    isLatestForRoom &&
    callLog.status === "live" &&
    (Boolean(liveRoom && liveRoom.participants.length > 0) || ageMs < 15_000);
  const isDeclined = !isLive && callLog.status === "declined";
  const isMissed = !isLive && (callLog.status === "missed" || isDeclined);
  const liveCount =
    liveRoom?.participants.length ?? callLog.participantsCount ?? 1;

  const heading = isLive
    ? isVideo
      ? "Video call in progress"
      : "Audio call in progress"
    : isDeclined
    ? isVideo
      ? "Video call declined"
      : "Audio call declined"
    : isMissed
    ? isCaller
      ? isVideo
        ? "Video call · No answer"
        : "Audio call · No answer"
      : isVideo
      ? "Missed video call"
      : "Missed audio call"
    : isVideo
    ? "Video call"
    : "Audio call";

  const subtitleParts: string[] = [];
  if (isLive) {
    subtitleParts.push(
      conversation.type === "GROUP"
        ? `${callerFirst} started · ${liveCount} in call`
        : `${liveCount} in call`
    );
  } else if (isDeclined) {
    if (callLog.declinedById === meId) {
      subtitleParts.push("You declined");
    } else if (callLog.declinedByName) {
      subtitleParts.push(`Declined by ${callLog.declinedByName}`);
    } else {
      subtitleParts.push("Declined");
    }
  } else if (isMissed) {
    subtitleParts.push(isCaller ? "Unanswered" : `From ${callerFirst}`);
  } else {
    if (callLog.durationSec && callLog.durationSec > 0) {
      subtitleParts.push(formatCallDurationShort(callLog.durationSec));
    } else {
      subtitleParts.push("Ended");
    }
    if (
      conversation.type === "GROUP" &&
      callLog.participantsCount &&
      callLog.participantsCount >= 2
    ) {
      subtitleParts.push(`${callLog.participantsCount} joined`);
    }
  }
  subtitleParts.push(formatMessageTime(message.createdAt));

  return (
    <div className="my-2.5 flex justify-center">
      <div
        className={cn(
          "flex w-full max-w-[348px] items-center gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors",
          isLive
            ? "border-emerald-500/30 bg-emerald-500/[0.07] dark:border-emerald-500/30 dark:bg-emerald-500/[0.08]"
            : isMissed
            ? "border-rose-500/20 bg-white dark:border-rose-500/20 dark:bg-[#17181E]"
            : "border-[#EAECF0] bg-white dark:border-white/[0.07] dark:bg-[#17181E]"
        )}
      >
        <span
          className={cn(
            "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
            isLive
              ? "bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400"
              : isMissed
              ? "bg-rose-500/12 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400"
              : "bg-[#F3F4F6] text-[#525866] dark:bg-white/[0.07] dark:text-[#C4C9D4]"
          )}
        >
          {isMissed ? (
            isVideo ? (
              <VideoOff className="h-4 w-4" />
            ) : (
              <PhoneOff className="h-4 w-4" />
            )
          ) : isVideo ? (
            <Video className="h-4 w-4" />
          ) : (
            <Phone className="h-4 w-4" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-[#20232B] dark:text-[#F4F6FA]">
            {heading}
          </p>
          <p className="truncate text-[11.5px] text-[#737987] dark:text-[#969DA9]">
            {subtitleParts.join(" · ")}
          </p>
        </div>

        {isLive ? (
          <button
            type="button"
            disabled={inThisCall}
            onClick={() => onJoin(isVideo)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
              inThisCall
                ? "cursor-default bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-[#071A10] dark:hover:bg-emerald-400"
            )}
          >
            {inThisCall ? "In call" : "Join"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onJoin(isVideo)}
            className="shrink-0 rounded-full border border-[#E2E5EC] px-2.5 py-1 text-[11.5px] font-medium text-[#374151] transition-colors hover:bg-[#F5F6F8] dark:border-white/[0.10] dark:text-[#D5DAE4] dark:hover:bg-white/[0.06]"
          >
            {isMissed && !isCaller ? "Call back" : "Call again"}
          </button>
        )}
      </div>
    </div>
  );
}

