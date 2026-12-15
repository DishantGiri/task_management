"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  playNotificationChime,
  playPokeSound,
  playReminderSound,
  preparePokeSound,
  showDesktopPopoutNotification,
  stopPokeSound,
} from "@/lib/notifications/desktop-notify";
import {
  startIncomingCallRingtone,
  stopIncomingCallRingtone,
} from "@/lib/notifications/call-sounds";
import { PokeToast } from "@/components/chat/poke-toast";
import { MeetingReminderToast } from "@/components/chat/meeting-reminder-toast";
import { IncomingCallToast } from "@/components/chat/incoming-call-toast";
import {
  CallRoomOverlay,
  type ActiveCallSession,
} from "@/components/chat/call-room-overlay";
import type {
  CallRoomSummaryDTO,
  ChatAttachmentDTO,
  ChatConversationDTO,
  ChatMeetingDTO,
  ChatMeetingResponse,
  ChatMessageDTO,
  ChatStreamEvent,
  ChatUser,
} from "@/lib/chat/types";
import { conversationTitle, messagePreview } from "@/components/chat/chat-utils";

interface ThreadState {
  items: ChatMessageDTO[];
  hasMore: boolean;
  loaded: boolean;
  loadingOlder: boolean;
}

interface TypingEntry {
  name: string;
  until: number;
}

export interface CreateGroupInput {
  name: string;
  description?: string;
  memberIds: string[];
  color?: string;
  avatarUrl?: string | null;
}

export interface ConversationPatch {
  name?: string;
  description?: string | null;
  color?: string;
  avatarUrl?: string | null;
  addMemberIds?: string[];
  removeMemberId?: string;
  promoteMemberId?: string;
  muted?: boolean;
}

export interface CreateMeetingInput {
  title: string;
  description?: string;
  startsAt: string;
  durationMin: number;
  link?: string;
  remindMinutes: number;
}

interface ChatContextValue {
  me: ChatUser;
  ready: boolean;
  conversations: ChatConversationDTO[];
  totalUnread: number;
  threads: Record<string, ThreadState>;
  typing: Record<string, Record<string, TypingEntry>>;
  onlineUserIds: Set<string>;
  directory: ChatUser[];
  loadDirectory: () => Promise<void>;
  loadThread: (conversationId: string) => Promise<void>;
  loadOlder: (conversationId: string) => Promise<void>;
  sendMessage: (
    conversationId: string,
    content: string,
    replyTo?: ChatMessageDTO | null,
    mentions?: { ids: string[]; all: boolean },
    attachments?: ChatAttachmentDTO[]
  ) => Promise<void>;
  retryMessage: (conversationId: string, clientId: string) => Promise<void>;
  editMessage: (messageId: string, content: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  markRead: (conversationId: string) => void;
  notifyTyping: (conversationId: string) => void;
  openDirect: (userId: string) => Promise<ChatConversationDTO | null>;
  createGroup: (input: CreateGroupInput) => Promise<ChatConversationDTO | null>;
  updateConversation: (
    conversationId: string,
    patch: ConversationPatch
  ) => Promise<boolean>;
  leaveConversation: (conversationId: string) => Promise<boolean>;
  deleteConversation: (conversationId: string) => Promise<boolean>;
  /** Mark a conversation as on-screen so new messages are auto-read. */
  setViewing: (conversationId: string, viewing: boolean) => void;
  /** Pinned messages per conversation (loaded on demand). */
  pins: Record<string, ChatMessageDTO[]>;
  loadPins: (conversationId: string) => Promise<void>;
  setMessagePinned: (messageId: string, pinned: boolean) => Promise<void>;
  toggleReaction: (message: ChatMessageDTO, emoji: string) => Promise<void>;
  setConversationPinned: (conversationId: string, pinned: boolean) => Promise<void>;
  markUnreadFrom: (conversationId: string, messageId: string) => Promise<void>;
  searchMessages: (q: string) => Promise<ChatMessageDTO[]>;
  /** Ask the open thread to scroll to (and flash) a message. */
  focusTarget: { conversationId: string; messageId: string; nonce: number } | null;
  focusMessage: (conversationId: string, messageId: string) => void;
  createMeeting: (
    conversationId: string,
    input: CreateMeetingInput
  ) => Promise<boolean>;
  rsvpMeeting: (meeting: ChatMeetingDTO, response: ChatMeetingResponse) => Promise<void>;
  cancelMeeting: (meeting: ChatMeetingDTO) => Promise<void>;
  /** Poke someone: plays a sound and alert on their side. */
  poke: (userId: string, name?: string, silent?: boolean) => Promise<boolean>;
  /** Poke everyone else in a group chat. */
  pokeGroup: (conversationId: string, name?: string | null) => Promise<boolean>;
  /** Increments on every poke received (for small UI reactions). */
  pokeSignal: number;
  /** Floating bubble state, shared so the full page can hand off to it. */
  bubbleOpen: boolean;
  setBubbleOpen: (open: boolean) => void;
  bubbleConversationId: string | null;
  setBubbleConversationId: (id: string | null) => void;
  /** Active WebRTC video/audio call rooms keyed by roomId. */
  activeCalls: Record<string, CallRoomSummaryDTO>;
  /** Currently joined WebRTC call session, if any. */
  currentCall: ActiveCallSession | null;
  joinCall: (session: ActiveCallSession) => void;
  leaveCall: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat must be used inside <ChatProvider>");
  return ctx;
}

const EMPTY_THREAD: ThreadState = {
  items: [],
  hasMore: false,
  loaded: false,
  loadingOlder: false,
};

function sortConversations(list: ChatConversationDTO[]) {
  return [...list].sort((a, b) => {
    // Pinned conversations first (most recently pinned on top), then by activity.
    if (a.pinnedAt || b.pinnedAt) {
      if (!a.pinnedAt) return 1;
      if (!b.pinnedAt) return -1;
      return new Date(b.pinnedAt).getTime() - new Date(a.pinnedAt).getTime();
    }
    return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
  });
}

async function jsonFetch<T>(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; data?: T; error?: string; raw?: unknown }> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json?.error || "Something went wrong" };
    return { ok: true, data: json?.data as T, raw: json };
  } catch {
    return { ok: false, error: "Network error — check your connection" };
  }
}

export function ChatProvider({
  me,
  children,
}: {
  me: ChatUser;
  children: React.ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [conversations, setConversations] = useState<ChatConversationDTO[]>([]);
  const [threads, setThreads] = useState<Record<string, ThreadState>>({});
  const [typing, setTyping] = useState<Record<string, Record<string, TypingEntry>>>(
    {}
  );
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [directory, setDirectory] = useState<ChatUser[]>([]);
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [pokeSignal, setPokeSignal] = useState(0);
  const [pins, setPins] = useState<Record<string, ChatMessageDTO[]>>({});
  const [focusTarget, setFocusTarget] = useState<ChatContextValue["focusTarget"]>(null);
  const pokeRef = useRef<
    (userId: string, name?: string, silent?: boolean) => Promise<boolean>
  >(
    async () => false
  );
  const [bubbleConversationId, setBubbleConversationId] = useState<string | null>(
    null
  );
  const [activeCalls, setActiveCalls] = useState<Record<string, CallRoomSummaryDTO>>({});
  const [currentCall, setCurrentCall] = useState<ActiveCallSession | null>(null);
  const currentCallRef = useRef<ActiveCallSession | null>(null);
  currentCallRef.current = currentCall;
  const callListenersRef = useRef<Set<(ev: ChatStreamEvent) => void>>(new Set());

  const subscribeCallEvents = useCallback(
    (handler: (ev: ChatStreamEvent) => void) => {
      callListenersRef.current.add(handler);
      return () => {
        callListenersRef.current.delete(handler);
      };
    },
    []
  );

  const joinCall = useCallback((session: ActiveCallSession) => {
    stopIncomingCallRingtone();
    toast.dismiss(`call-incoming-${session.roomId}`);
    setCurrentCall(session);
  }, []);

  const leaveCall = useCallback(() => {
    setCurrentCall(null);
  }, []);

  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const threadsRef = useRef(threads);
  threadsRef.current = threads;
  const viewingRef = useRef<Map<string, number>>(new Map());
  const pendingReadRef = useRef<Set<string>>(new Set());
  const lastTypingSentRef = useRef<Map<string, number>>(new Map());
  const fetchingConvRef = useRef<Set<string>>(new Set());
  const directoryLoadedRef = useRef(false);

  /* ------------------------------ helpers ------------------------------ */

  const upsertConversation = useCallback((conv: ChatConversationDTO) => {
    setConversations((prev) =>
      sortConversations([conv, ...prev.filter((c) => c.id !== conv.id)])
    );
  }, []);

  const patchThread = useCallback(
    (conversationId: string, fn: (t: ThreadState) => ThreadState) => {
      setThreads((prev) => ({
        ...prev,
        [conversationId]: fn(prev[conversationId] ?? EMPTY_THREAD),
      }));
    },
    []
  );

  const isViewing = useCallback(
    (conversationId: string) =>
      (viewingRef.current.get(conversationId) ?? 0) > 0 &&
      typeof document !== "undefined" &&
      document.visibilityState === "visible",
    []
  );

  const markRead = useCallback((conversationId: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
    );
    if (pendingReadRef.current.has(conversationId)) return;
    pendingReadRef.current.add(conversationId);
    // Small debounce so bursts of messages produce one request.
    setTimeout(() => {
      pendingReadRef.current.delete(conversationId);
      fetch(`/api/chat/conversations/${conversationId}/read`, {
        method: "POST",
      }).catch(() => {});
    }, 400);
  }, []);

  const fetchConversation = useCallback(
    async (conversationId: string) => {
      if (fetchingConvRef.current.has(conversationId)) return;
      fetchingConvRef.current.add(conversationId);
      const res = await jsonFetch<ChatConversationDTO>(
        `/api/chat/conversations/${conversationId}`
      );
      fetchingConvRef.current.delete(conversationId);
      if (res.ok && res.data) upsertConversation(res.data);
    },
    [upsertConversation]
  );

  const loadConversations = useCallback(async () => {
    const res = await jsonFetch<ChatConversationDTO[]>("/api/chat/conversations");
    if (res.ok && res.data) setConversations(sortConversations(res.data));
    setReady(true);
  }, []);

  const loadPresence = useCallback(async () => {
    const res = await jsonFetch<string[]>("/api/chat/presence");
    if (res.ok && res.data) setOnlineUserIds(new Set(res.data));
  }, []);

  const loadActiveCalls = useCallback(async () => {
    const res = await jsonFetch<{ rooms: CallRoomSummaryDTO[] }>("/api/chat/calls");
    if (res.ok && res.data?.rooms) {
      const next: Record<string, CallRoomSummaryDTO> = {};
      for (const room of res.data.rooms) {
        if (room.participants.length > 0) next[room.roomId] = room;
      }
      setActiveCalls(next);
    }
  }, []);

  const loadDirectory = useCallback(async () => {
    if (directoryLoadedRef.current) return;
    directoryLoadedRef.current = true;
    const res = await jsonFetch<ChatUser[]>("/api/chat/users");
    if (res.ok && res.data) setDirectory(res.data);
    else directoryLoadedRef.current = false;
  }, []);

  /* --------------------------- realtime events -------------------------- */

  const handleEvent = useCallback(
    (event: ChatStreamEvent) => {
      switch (event.kind) {
        case "message": {
          const msg = event.message;
          const mine = msg.senderId === me.id;

          patchThread(msg.conversationId, (t) => {
            if (!t.loaded) return t;
            if (t.items.some((m) => m.id === msg.id)) return t;
            if (mine) {
              const pendingIdx = t.items.findIndex(
                (m) =>
                  m.pending &&
                  m.content === msg.content &&
                  m.attachments.length === msg.attachments.length
              );
              if (pendingIdx >= 0) {
                const items = [...t.items];
                items[pendingIdx] = msg;
                return { ...t, items };
              }
            }
            return { ...t, items: [...t.items, msg] };
          });

          // Clear the sender's typing indicator once their message lands.
          setTyping((prev) => {
            const conv = prev[msg.conversationId];
            if (!conv?.[msg.senderId]) return prev;
            const next = { ...conv };
            delete next[msg.senderId];
            return { ...prev, [msg.conversationId]: next };
          });

          const known = conversationsRef.current.find(
            (c) => c.id === msg.conversationId
          );
          if (!known) {
            void fetchConversation(msg.conversationId);
          } else {
            const viewing = isViewing(msg.conversationId);
            setConversations((prev) =>
              sortConversations(
                prev.map((c) =>
                  c.id === msg.conversationId
                    ? {
                        ...c,
                        lastMessage: msg,
                        lastMessageAt: msg.createdAt,
                        unreadCount:
                          mine || msg.type === "SYSTEM" || viewing
                            ? c.unreadCount
                            : c.unreadCount + 1,
                      }
                    : c
                )
              )
            );
            if (!mine && viewing) markRead(msg.conversationId);
          }

          // Mentions of me arrive as a regular notification (sound + inbox),
          // so don't double-alert for those here.
          const mentionsMe =
            msg.content.includes(`@${me.name}`) ||
            (known?.type === "GROUP" && /(^|\s)@all\b/.test(msg.content));
          if (
            !mine &&
            msg.type === "TEXT" &&
            !mentionsMe &&
            !isViewing(msg.conversationId) &&
            !known?.isMuted
          ) {
            playNotificationChime();
            if (document.hidden) {
              showDesktopPopoutNotification({
                id: `chat-${msg.id}`,
                title: msg.sender.name,
                body: messagePreview(msg, 160),
                onClick: () => {
                  setBubbleConversationId(msg.conversationId);
                  setBubbleOpen(true);
                },
              });
            }
            const title = known
              ? known.type === "GROUP"
                ? `${msg.sender.name} in ${conversationTitle(known, me.id)}`
                : msg.sender.name
              : msg.sender.name;
            toast(title, {
              description: messagePreview(msg, 120),
              duration: 5000,
              action: {
                label: "Reply",
                onClick: () => {
                  setBubbleConversationId(msg.conversationId);
                  setBubbleOpen(true);
                },
              },
            });
          }
          break;
        }
        case "message-updated": {
          const msg = event.message;
          patchThread(msg.conversationId, (t) => ({
            ...t,
            items: t.items.map((m) => {
              if (m.id === msg.id) return msg;
              if (m.replyTo?.id === msg.id) {
                return {
                  ...m,
                  replyTo: {
                    ...m.replyTo,
                    content: msg.content,
                    deletedAt: msg.deletedAt,
                  },
                };
              }
              return m;
            }),
          }));
          setConversations((prev) =>
            prev.map((c) =>
              c.id === msg.conversationId && c.lastMessage?.id === msg.id
                ? { ...c, lastMessage: msg }
                : c
            )
          );
          setPins((prev) => {
            const list = prev[msg.conversationId];
            if (!list) return prev;
            const without = list.filter((m) => m.id !== msg.id);
            const next =
              msg.pinnedAt && !msg.deletedAt
                ? [msg, ...without].sort(
                    (a, b) =>
                      new Date(b.pinnedAt!).getTime() - new Date(a.pinnedAt!).getTime()
                  )
                : without;
            return { ...prev, [msg.conversationId]: next };
          });
          break;
        }
        case "conversation": {
          const conv = event.conversation;
          const viewing = isViewing(conv.id);
          upsertConversation(viewing ? { ...conv, unreadCount: 0 } : conv);
          if (viewing && conv.unreadCount > 0) markRead(conv.id);
          break;
        }
        case "conversation-removed": {
          setConversations((prev) =>
            prev.filter((c) => c.id !== event.conversationId)
          );
          setThreads((prev) => {
            const next = { ...prev };
            delete next[event.conversationId];
            return next;
          });
          setBubbleConversationId((cur) =>
            cur === event.conversationId ? null : cur
          );
          break;
        }
        case "read": {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === event.conversationId
                ? {
                    ...c,
                    unreadCount: event.userId === me.id ? 0 : c.unreadCount,
                    members: c.members.map((m) =>
                      m.userId === event.userId
                        ? { ...m, lastReadAt: event.lastReadAt }
                        : m
                    ),
                  }
                : c
            )
          );
          break;
        }
        case "poke": {
          const first = event.from.name.split(" ")[0];
          void playPokeSound();
          setPokeSignal((n) => n + 1);
          toast.custom(
            (t) => (
              <PokeToast
                from={event.from}
                group={event.group}
                onOpenGroup={() => {
                  if (!event.group) return;
                  setBubbleConversationId(event.group.id);
                  setBubbleOpen(true);
                }}
                onPokeBack={() => {
                  stopPokeSound();
                  return pokeRef.current(event.from.id, event.from.name, true);
                }}
                onDismiss={() => {
                  stopPokeSound();
                  toast.dismiss(t);
                }}
              />
            ),
            {
              id: event.group ? `poke-group-${event.group.id}` : `poke-${event.from.id}`,
              duration: Infinity,
              unstyled: true,
              // Closing the buzz (✕, swipe, buzz back, or opening chat) silences it.
              onDismiss: () => stopPokeSound(),
              onAutoClose: () => stopPokeSound(),
              // Override the global toast chrome (bg/border/padding) so only the card shows.
              style: {
                background: "transparent",
                border: "none",
                boxShadow: "none",
                padding: 0,
                width: "auto",
              },
            }
          );
          if (document.hidden) {
            showDesktopPopoutNotification({
              id: `poke-${event.id}`,
              title: event.group
                ? `${event.from.name} buzzed everyone in ${event.group.name} ⚡`
                : `${event.from.name} buzzed you ⚡`,
              body: `Open Lakshya to buzz ${first} back`,
            });
          }
          break;
        }
        case "meeting-reminder": {
          playReminderSound();
          const { meeting, phase, conversationTitle } = event;
          toast.custom(
            (t) => (
              <MeetingReminderToast
                meeting={meeting}
                phase={phase}
                conversationTitle={conversationTitle}
                onOpenChat={() => {
                  setBubbleConversationId(meeting.conversationId);
                  setBubbleOpen(true);
                }}
                onJoinCall={() =>
                  joinCall({
                    roomId: `meeting:${meeting.id}`,
                    conversationId: meeting.conversationId,
                    meetingId: meeting.id,
                    title: meeting.title,
                    initialVideo: true,
                  })
                }
                onDismiss={() => toast.dismiss(t)}
              />
            ),
            {
              id: `meeting-${meeting.id}-${phase}`,
              duration: phase === "now" ? 30_000 : 15_000,
              unstyled: true,
              style: {
                background: "transparent",
                border: "none",
                boxShadow: "none",
                padding: 0,
                width: "auto",
              },
            }
          );
          if (document.hidden) {
            showDesktopPopoutNotification({
              id: `meeting-${meeting.id}-${phase}`,
              title: `📅 ${meeting.title}`,
              body: phase === "now" ? "Starting now" : "Starting soon",
              onClick: () => {
                if (meeting.link) window.open(meeting.link, "_blank", "noopener");
              },
            });
          }
          break;
        }
        case "typing": {
          setTyping((prev) => ({
            ...prev,
            [event.conversationId]: {
              ...(prev[event.conversationId] || {}),
              [event.user.id]: { name: event.user.name, until: Date.now() + 4500 },
            },
          }));
          break;
        }
        case "call-room-update": {
          if (!event.room || event.room.participants.length === 0) {
            stopIncomingCallRingtone();
            toast.dismiss(`call-incoming-${event.roomId}`);
          }
          setActiveCalls((prev) => {
            const next = { ...prev };
            if (!event.room || event.room.participants.length === 0) {
              delete next[event.roomId];
            } else {
              next[event.roomId] = event.room;
            }
            return next;
          });
          break;
        }
        case "call-incoming": {
          if (event.from.id === me.id) break;
          if (currentCallRef.current?.roomId === event.room.roomId) break;
          startIncomingCallRingtone();
          const { room, from, audioOnly } = event;
          toast.custom(
            (t) => (
              <IncomingCallToast
                room={room}
                from={from}
                audioOnly={audioOnly}
                onJoinVideo={() => {
                  stopIncomingCallRingtone();
                  toast.dismiss(t);
                  joinCall({
                    roomId: room.roomId,
                    conversationId: room.conversationId,
                    meetingId: room.meetingId,
                    title: room.title,
                    initialVideo: true,
                  });
                }}
                onJoinAudio={() => {
                  stopIncomingCallRingtone();
                  toast.dismiss(t);
                  joinCall({
                    roomId: room.roomId,
                    conversationId: room.conversationId,
                    meetingId: room.meetingId,
                    title: room.title,
                    initialVideo: false,
                  });
                }}
                onDecline={() => {
                  stopIncomingCallRingtone();
                  toast.dismiss(t);
                  void fetch("/api/chat/calls", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "decline",
                      roomId: room.roomId,
                      conversationId: room.conversationId,
                    }),
                  }).catch(() => {});
                }}
              />
            ),
            {
              id: `call-incoming-${room.roomId}`,
              duration: 30_000,
              onDismiss: () => stopIncomingCallRingtone(),
              onAutoClose: () => stopIncomingCallRingtone(),
              unstyled: true,
              style: {
                background: "transparent",
                border: "none",
                boxShadow: "none",
                padding: 0,
                width: "auto",
              },
            }
          );
          if (document.hidden) {
            showDesktopPopoutNotification({
              id: `call-incoming-${room.roomId}`,
              title: audioOnly
                ? `${from.name} started an audio call`
                : `${from.name} started a video call`,
              body: room.title,
            });
          }
          break;
        }
        case "call-peer-joined":
        case "call-peer-left":
        case "call-peer-updated":
        case "call-signal":
        case "call-declined": {
          for (const listener of callListenersRef.current) {
            listener(event);
          }
          break;
        }
      }
    },
    [
      fetchConversation,
      isViewing,
      joinCall,
      markRead,
      me.id,
      me.name,
      patchThread,
      upsertConversation,
    ]
  );

  const handleEventRef = useRef(handleEvent);
  handleEventRef.current = handleEvent;

  useEffect(() => {
    void loadConversations();
    void loadPresence();
    void loadActiveCalls();

    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      if (closed || typeof EventSource === "undefined") return;
      es = new EventSource("/api/chat/stream");
      es.addEventListener("chat", (e) => {
        try {
          handleEventRef.current(JSON.parse((e as MessageEvent).data));
        } catch {
          // ignore malformed payload
        }
      });
      es.addEventListener("connected", () => {
        // Catch up on anything missed while disconnected.
        void loadConversations();
        void loadActiveCalls();
      });
      es.onerror = () => {
        if (es?.readyState === EventSource.CLOSED) {
          es.close();
          reconnectTimer = setTimeout(connect, 3000);
        }
      };
    };
    connect();

    const presenceTimer = setInterval(loadPresence, 45000);
    const reconcileTimer = setInterval(loadConversations, 90000);

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      for (const [id, count] of viewingRef.current) {
        if (count <= 0) continue;
        const conv = conversationsRef.current.find((c) => c.id === id);
        if (conv && conv.unreadCount > 0) markRead(id);
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      closed = true;
      es?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(presenceTimer);
      clearInterval(reconcileTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadActiveCalls, loadConversations, loadPresence, markRead]);

  // Preload the poke sound and unlock audio on the first interaction.
  useEffect(() => preparePokeSound(), []);

  // Expire stale typing indicators.
  useEffect(() => {
    const timer = setInterval(() => {
      setTyping((prev) => {
        const now = Date.now();
        let changed = false;
        const next: typeof prev = {};
        for (const [convId, users] of Object.entries(prev)) {
          const kept: Record<string, TypingEntry> = {};
          for (const [uid, entry] of Object.entries(users)) {
            if (entry.until > now) kept[uid] = entry;
            else changed = true;
          }
          if (Object.keys(kept).length) next[convId] = kept;
        }
        return changed ? next : prev;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, []);

  /* ------------------------------- actions ------------------------------ */

  const loadThread = useCallback(
    async (conversationId: string) => {
      const current = threadsRef.current[conversationId];
      if (current?.loaded) return;
      const res = await jsonFetch<ChatMessageDTO[]>(
        `/api/chat/conversations/${conversationId}/messages?limit=40`
      );
      if (!res.ok || !res.data) return;
      const hasMore = Boolean((res.raw as { hasMore?: boolean })?.hasMore);
      patchThread(conversationId, (t) => {
        // Merge anything that arrived over SSE while loading.
        const ids = new Set(res.data!.map((m) => m.id));
        const extra = t.items.filter((m) => !ids.has(m.id));
        return {
          items: [...res.data!, ...extra],
          hasMore,
          loaded: true,
          loadingOlder: false,
        };
      });
    },
    [patchThread]
  );

  const loadOlder = useCallback(
    async (conversationId: string) => {
      const t = threadsRef.current[conversationId];
      if (!t?.loaded || !t.hasMore || t.loadingOlder) return;
      const oldest = t.items.find((m) => !m.pending);
      if (!oldest) return;
      patchThread(conversationId, (s) => ({ ...s, loadingOlder: true }));
      const res = await jsonFetch<ChatMessageDTO[]>(
        `/api/chat/conversations/${conversationId}/messages?limit=40&before=${encodeURIComponent(
          oldest.createdAt
        )}`
      );
      patchThread(conversationId, (s) => {
        if (!res.ok || !res.data) return { ...s, loadingOlder: false };
        const ids = new Set(s.items.map((m) => m.id));
        return {
          ...s,
          items: [...res.data.filter((m) => !ids.has(m.id)), ...s.items],
          hasMore: Boolean((res.raw as { hasMore?: boolean })?.hasMore),
          loadingOlder: false,
        };
      });
    },
    [patchThread]
  );

  const deliver = useCallback(
    async (conversationId: string, optimistic: ChatMessageDTO) => {
      const res = await jsonFetch<ChatMessageDTO>(
        `/api/chat/conversations/${conversationId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({
            content: optimistic.content,
            replyToId: optimistic.replyTo?.id ?? null,
            mentionIds: optimistic.mentionIds ?? [],
            mentionAll: optimistic.mentionAll ?? false,
            attachmentIds: optimistic.attachments.map((a) => a.id),
          }),
        }
      );

      if (!res.ok || !res.data) {
        patchThread(conversationId, (t) => ({
          ...t,
          items: t.items.map((m) =>
            m.clientId === optimistic.clientId
              ? { ...m, pending: false, failed: true }
              : m
          ),
        }));
        toast.error(res.error || "Message not sent");
        return;
      }

      const saved = res.data;
      patchThread(conversationId, (t) => {
        const withoutTemp = t.items.filter(
          (m) => m.clientId !== optimistic.clientId
        );
        if (withoutTemp.some((m) => m.id === saved.id)) {
          return { ...t, items: withoutTemp };
        }
        // Keep position of the optimistic bubble.
        const idx = t.items.findIndex((m) => m.clientId === optimistic.clientId);
        if (idx < 0) return { ...t, items: [...withoutTemp, saved] };
        const items = [...t.items];
        items[idx] = saved;
        return { ...t, items };
      });
      setConversations((prev) =>
        sortConversations(
          prev.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  lastMessage: saved,
                  lastMessageAt: saved.createdAt,
                  unreadCount: 0,
                }
              : c
          )
        )
      );
    },
    [patchThread]
  );

  const sendMessage = useCallback(
    async (
      conversationId: string,
      content: string,
      replyTo?: ChatMessageDTO | null,
      mentions?: { ids: string[]; all: boolean },
      attachments: ChatAttachmentDTO[] = []
    ) => {
      const text = content.trim();
      if (!text && attachments.length === 0) return;
      const clientId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const optimistic: ChatMessageDTO = {
        id: clientId,
        clientId,
        conversationId,
        senderId: me.id,
        type: "TEXT",
        content: text,
        createdAt: new Date().toISOString(),
        editedAt: null,
        deletedAt: null,
        sender: me,
        attachments,
        reactions: [],
        pinnedAt: null,
        pinnedBy: null,
        meeting: null,
        replyTo: replyTo
          ? {
              id: replyTo.id,
              content: replyTo.content,
              deletedAt: replyTo.deletedAt,
              sender: { id: replyTo.sender.id, name: replyTo.sender.name },
            }
          : null,
        pending: true,
        mentionIds: mentions?.ids ?? [],
        mentionAll: mentions?.all ?? false,
      };
      patchThread(conversationId, (t) => ({
        ...t,
        items: [...t.items, optimistic],
      }));
      lastTypingSentRef.current.delete(conversationId);
      await deliver(conversationId, optimistic);
    },
    [deliver, me, patchThread]
  );

  const retryMessage = useCallback(
    async (conversationId: string, clientId: string) => {
      const msg = threadsRef.current[conversationId]?.items.find(
        (m) => m.clientId === clientId
      );
      if (!msg) return;
      patchThread(conversationId, (t) => ({
        ...t,
        items: t.items.map((m) =>
          m.clientId === clientId ? { ...m, pending: true, failed: false } : m
        ),
      }));
      await deliver(conversationId, msg);
    },
    [deliver, patchThread]
  );

  const editMessage = useCallback(async (messageId: string, content: string) => {
    const res = await jsonFetch<ChatMessageDTO>(`/api/chat/messages/${messageId}`, {
      method: "PATCH",
      body: JSON.stringify({ content }),
    });
    if (!res.ok) toast.error(res.error || "Couldn't edit message");
  }, []);

  const deleteMessage = useCallback(async (messageId: string) => {
    const res = await jsonFetch<ChatMessageDTO>(`/api/chat/messages/${messageId}`, {
      method: "DELETE",
    });
    if (!res.ok) toast.error(res.error || "Couldn't delete message");
  }, []);

  const notifyTyping = useCallback((conversationId: string) => {
    const last = lastTypingSentRef.current.get(conversationId) ?? 0;
    if (Date.now() - last < 2500) return;
    lastTypingSentRef.current.set(conversationId, Date.now());
    fetch(`/api/chat/conversations/${conversationId}/typing`, {
      method: "POST",
    }).catch(() => {});
  }, []);

  const openDirect = useCallback(
    async (userId: string) => {
      const existing = conversationsRef.current.find(
        (c) =>
          c.type === "DIRECT" && c.members.some((m) => m.userId === userId)
      );
      if (existing) return existing;
      const res = await jsonFetch<ChatConversationDTO>("/api/chat/conversations", {
        method: "POST",
        body: JSON.stringify({ type: "DIRECT", userId }),
      });
      if (!res.ok || !res.data) {
        toast.error(res.error || "Couldn't start the conversation");
        return null;
      }
      upsertConversation(res.data);
      return res.data;
    },
    [upsertConversation]
  );

  const createGroup = useCallback(
    async (input: CreateGroupInput) => {
      const res = await jsonFetch<ChatConversationDTO>("/api/chat/conversations", {
        method: "POST",
        body: JSON.stringify({ type: "GROUP", ...input }),
      });
      if (!res.ok || !res.data) {
        toast.error(res.error || "Couldn't create the group");
        return null;
      }
      upsertConversation(res.data);
      return res.data;
    },
    [upsertConversation]
  );

  const updateConversation = useCallback(
    async (conversationId: string, patch: ConversationPatch) => {
      const res = await jsonFetch<ChatConversationDTO>(
        `/api/chat/conversations/${conversationId}`,
        { method: "PATCH", body: JSON.stringify(patch) }
      );
      if (!res.ok) {
        toast.error(res.error || "Couldn't update the conversation");
        return false;
      }
      if (res.data) upsertConversation(res.data);
      return true;
    },
    [upsertConversation]
  );

  const leaveConversation = useCallback(async (conversationId: string) => {
    const res = await jsonFetch(`/api/chat/conversations/${conversationId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error(res.error || "Couldn't leave the group");
      return false;
    }
    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
    setBubbleConversationId((cur) => (cur === conversationId ? null : cur));
    return true;
  }, []);

  const deleteConversation = useCallback(async (conversationId: string) => {
    const res = await jsonFetch(
      `/api/chat/conversations/${conversationId}?mode=delete`,
      {
        method: "DELETE",
      }
    );
    if (!res.ok) {
      toast.error(res.error || "Couldn't delete the conversation");
      return false;
    }
    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
    setThreads((prev) => {
      if (!(conversationId in prev)) return prev;
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
    setPins((prev) => {
      if (!(conversationId in prev)) return prev;
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
    setBubbleConversationId((cur) => (cur === conversationId ? null : cur));
    toast.success("Conversation deleted");
    return true;
  }, []);

  const replaceMessage = useCallback(
    (msg: ChatMessageDTO) => {
      patchThread(msg.conversationId, (t) => ({
        ...t,
        items: t.items.map((m) => (m.id === msg.id ? msg : m)),
      }));
    },
    [patchThread]
  );

  const loadPins = useCallback(async (conversationId: string) => {
    const res = await jsonFetch<ChatMessageDTO[]>(
      `/api/chat/conversations/${conversationId}/pins`
    );
    if (res.ok && res.data) setPins((p) => ({ ...p, [conversationId]: res.data! }));
  }, []);

  const setMessagePinned = useCallback(
    async (messageId: string, pinned: boolean) => {
      const res = await jsonFetch<ChatMessageDTO>(`/api/chat/messages/${messageId}/pin`, {
        method: "POST",
        body: JSON.stringify({ pinned }),
      });
      if (!res.ok) toast.error(res.error || "Couldn't update the pin");
      else if (res.data) replaceMessage(res.data);
    },
    [replaceMessage]
  );

  const toggleReaction = useCallback(
    async (message: ChatMessageDTO, emoji: string) => {
      // Optimistic toggle.
      const mine = message.reactions.find((r) => r.userId === me.id && r.emoji === emoji);
      const optimistic: ChatMessageDTO = {
        ...message,
        reactions: mine
          ? message.reactions.filter((r) => r !== mine)
          : [
              ...message.reactions,
              { id: `tmp-${Date.now()}`, emoji, userId: me.id, user: { id: me.id, name: me.name } },
            ],
      };
      replaceMessage(optimistic);
      const res = await jsonFetch<ChatMessageDTO>(
        `/api/chat/messages/${message.id}/reactions`,
        { method: "POST", body: JSON.stringify({ emoji }) }
      );
      if (!res.ok) {
        replaceMessage(message);
        toast.error(res.error || "Couldn't react");
      } else if (res.data) replaceMessage(res.data);
    },
    [me.id, me.name, replaceMessage]
  );

  const setConversationPinned = useCallback(
    async (conversationId: string, pinned: boolean) => {
      setConversations((prev) =>
        sortConversations(
          prev.map((c) =>
            c.id === conversationId
              ? { ...c, pinnedAt: pinned ? new Date().toISOString() : null }
              : c
          )
        )
      );
      const res = await jsonFetch<ChatConversationDTO>(
        `/api/chat/conversations/${conversationId}`,
        { method: "PATCH", body: JSON.stringify({ pinned }) }
      );
      if (!res.ok) toast.error(res.error || "Couldn't pin the conversation");
      else if (res.data) upsertConversation(res.data);
    },
    [upsertConversation]
  );

  const markUnreadFrom = useCallback(
    async (conversationId: string, messageId: string) => {
      const res = await jsonFetch<ChatConversationDTO>(
        `/api/chat/conversations/${conversationId}`,
        { method: "PATCH", body: JSON.stringify({ markUnreadFromMessageId: messageId }) }
      );
      if (!res.ok) toast.error(res.error || "Couldn't mark as unread");
      else if (res.data) upsertConversation(res.data);
    },
    [upsertConversation]
  );

  const searchMessages = useCallback(async (q: string) => {
    const res = await jsonFetch<ChatMessageDTO[]>(
      `/api/chat/search?q=${encodeURIComponent(q)}`
    );
    return res.ok && res.data ? res.data : [];
  }, []);

  const focusMessage = useCallback((conversationId: string, messageId: string) => {
    setFocusTarget({ conversationId, messageId, nonce: Date.now() });
  }, []);

  const createMeeting = useCallback(
    async (conversationId: string, input: CreateMeetingInput) => {
      const res = await jsonFetch<ChatMessageDTO>(
        `/api/chat/conversations/${conversationId}/meetings`,
        { method: "POST", body: JSON.stringify(input) }
      );
      if (!res.ok) {
        toast.error(res.error || "Couldn't schedule the meeting");
        return false;
      }
      toast.success("Meeting scheduled");
      return true;
    },
    []
  );

  const rsvpMeeting = useCallback(
    async (meeting: ChatMeetingDTO, response: ChatMeetingResponse) => {
      const res = await jsonFetch<ChatMessageDTO>(`/api/chat/meetings/${meeting.id}`, {
        method: "PATCH",
        body: JSON.stringify({ response }),
      });
      if (!res.ok) toast.error(res.error || "Couldn't save your response");
      else if (res.data) replaceMessage(res.data);
    },
    [replaceMessage]
  );

  const cancelMeeting = useCallback(
    async (meeting: ChatMeetingDTO) => {
      const res = await jsonFetch<ChatMessageDTO>(`/api/chat/meetings/${meeting.id}`, {
        method: "PATCH",
        body: JSON.stringify({ cancel: true }),
      });
      if (!res.ok) toast.error(res.error || "Couldn't cancel the meeting");
      else if (res.data) replaceMessage(res.data);
    },
    [replaceMessage]
  );

  const poke = useCallback(async (userId: string, name?: string, silent = false) => {
    const res = await jsonFetch("/api/poke", {
      method: "POST",
      body: JSON.stringify({ userId }),
    });
    if (!res.ok) {
      toast.error(res.error || "Couldn't buzz right now");
      return false;
    }
    if (!silent) {
      toast.success(name ? `You buzzed ${name.split(" ")[0]} ⚡` : "Buzzed ⚡", {
        duration: 2500,
      });
    }
    return true;
  }, []);
  pokeRef.current = poke;

  const pokeGroup = useCallback(async (conversationId: string, name?: string | null) => {
    const res = await jsonFetch<unknown>("/api/poke", {
      method: "POST",
      body: JSON.stringify({ conversationId }),
    });
    if (!res.ok) {
      toast.error(res.error || "Couldn't buzz the group right now");
      return false;
    }
    const count = (res.raw as { poked?: number })?.poked ?? 0;
    toast.success(
      `You buzzed ${count} ${count === 1 ? "person" : "people"}${name ? ` in ${name}` : ""} ⚡`,
      { duration: 2500 }
    );
    return true;
  }, []);

  const setViewing = useCallback(
    (conversationId: string, viewing: boolean) => {
      const map = viewingRef.current;
      const next = (map.get(conversationId) ?? 0) + (viewing ? 1 : -1);
      if (next <= 0) map.delete(conversationId);
      else map.set(conversationId, next);
      if (viewing) {
        const conv = conversationsRef.current.find((c) => c.id === conversationId);
        if (conv && conv.unreadCount > 0) markRead(conversationId);
      }
    },
    [markRead]
  );

  const totalUnread = useMemo(
    () =>
      conversations.reduce(
        (sum, c) => sum + (c.isMuted ? 0 : c.unreadCount),
        0
      ),
    [conversations]
  );

  const value = useMemo<ChatContextValue>(
    () => ({
      me,
      ready,
      conversations,
      totalUnread,
      threads,
      typing,
      onlineUserIds,
      directory,
      loadDirectory,
      loadThread,
      loadOlder,
      sendMessage,
      retryMessage,
      editMessage,
      deleteMessage,
      markRead,
      notifyTyping,
      openDirect,
      createGroup,
      updateConversation,
      leaveConversation,
      deleteConversation,
      setViewing,
      pins,
      loadPins,
      setMessagePinned,
      toggleReaction,
      setConversationPinned,
      markUnreadFrom,
      searchMessages,
      focusTarget,
      focusMessage,
      createMeeting,
      rsvpMeeting,
      cancelMeeting,
      poke,
      pokeGroup,
      pokeSignal,
      bubbleOpen,
      setBubbleOpen,
      bubbleConversationId,
      setBubbleConversationId,
      activeCalls,
      currentCall,
      joinCall,
      leaveCall,
    }),
    [
      me,
      ready,
      conversations,
      totalUnread,
      threads,
      typing,
      onlineUserIds,
      directory,
      loadDirectory,
      loadThread,
      loadOlder,
      sendMessage,
      retryMessage,
      editMessage,
      deleteMessage,
      markRead,
      notifyTyping,
      openDirect,
      createGroup,
      updateConversation,
      leaveConversation,
      deleteConversation,
      setViewing,
      pins,
      loadPins,
      setMessagePinned,
      toggleReaction,
      setConversationPinned,
      markUnreadFrom,
      searchMessages,
      focusTarget,
      focusMessage,
      createMeeting,
      rsvpMeeting,
      cancelMeeting,
      poke,
      pokeGroup,
      pokeSignal,
      bubbleOpen,
      bubbleConversationId,
      activeCalls,
      currentCall,
      joinCall,
      leaveCall,
    ]
  );

  return (
    <ChatContext.Provider value={value}>
      {children}
      {currentCall && (
        <CallRoomOverlay
          key={currentCall.roomId}
          session={currentCall}
          me={me}
          subscribeCallEvents={subscribeCallEvents}
          onEnded={leaveCall}
        />
      )}
    </ChatContext.Provider>
  );
}
