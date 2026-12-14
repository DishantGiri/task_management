import { emitChatEvent } from "@/lib/notifications/emitter";
import type {
  CallParticipantDTO,
  CallRoomSummaryDTO,
  ChatStreamEvent,
  IceServerConfig,
} from "@/lib/chat/types";

interface InternalParticipant extends CallParticipantDTO {
  lastSeenAt: number;
}

export interface EndedCallMeta {
  roomId: string;
  conversationId: string;
  meetingId: string | null;
  title: string;
  mode: "video" | "audio";
  logMessageId: string | null;
  status: "ended" | "missed" | "declined";
  durationSec: number;
  participantsCount: number;
  declinedByName?: string;
  declinedById?: string;
}

interface InternalCallRoom {
  roomId: string;
  conversationId: string;
  meetingId: string | null;
  title: string;
  mode: "video" | "audio";
  startedAt: string;
  startedAtMs: number;
  answeredAtMs: number | null;
  startedById: string;
  logMessageId: string | null;
  joinedUserIds: Set<string>;
  declinedByNames: Map<string, string>;
  participants: Map<string, InternalParticipant>;
}

const PEER_STALE_MS = 45_000;

const globalForCalls = globalThis as unknown as {
  __taskgarCallRooms?: Map<string, InternalCallRoom>;
  __taskgarCallEndHandler?: (ended: EndedCallMeta) => void;
};

function roomsMap(): Map<string, InternalCallRoom> {
  if (!globalForCalls.__taskgarCallRooms) {
    globalForCalls.__taskgarCallRooms = new Map();
  }
  return globalForCalls.__taskgarCallRooms;
}

export function registerCallEndHandler(handler: (ended: EndedCallMeta) => void) {
  globalForCalls.__taskgarCallEndHandler = handler;
}

export function getIceServers(): IceServerConfig[] {
  const servers: IceServerConfig[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];

  const turnUrl = (
    process.env.TURN_URL ||
    process.env.NEXT_PUBLIC_TURN_URL ||
    ""
  ).trim();
  if (turnUrl) {
    const turnUser = (
      process.env.TURN_USERNAME ||
      process.env.NEXT_PUBLIC_TURN_USERNAME ||
      ""
    ).trim();
    const turnCred = (
      process.env.TURN_CREDENTIAL ||
      process.env.NEXT_PUBLIC_TURN_CREDENTIAL ||
      ""
    ).trim();
    servers.push({
      urls: turnUrl.includes(",")
        ? turnUrl
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : turnUrl,
      ...(turnUser ? { username: turnUser } : {}),
      ...(turnCred ? { credential: turnCred } : {}),
    });
  }

  return servers;
}

function toParticipantDTO(p: InternalParticipant): CallParticipantDTO {
  return {
    peerId: p.peerId,
    userId: p.userId,
    name: p.name,
    avatarUrl: p.avatarUrl,
    micOn: p.micOn,
    camOn: p.camOn,
    screenOn: p.screenOn,
    handRaised: Boolean(p.handRaised),
    joinedAt: p.joinedAt,
  };
}

export function toRoomSummary(room: InternalCallRoom): CallRoomSummaryDTO {
  return {
    roomId: room.roomId,
    conversationId: room.conversationId,
    meetingId: room.meetingId,
    title: room.title,
    startedAt: room.startedAt,
    startedById: room.startedById,
    participants: Array.from(room.participants.values()).map(toParticipantDTO),
  };
}

function buildEndedMeta(room: InternalCallRoom): EndedCallMeta {
  const uniqueCount = room.joinedUserIds.size;
  const answered = uniqueCount >= 2;
  const durationSec = answered
    ? Math.max(
        1,
        Math.round((Date.now() - (room.answeredAtMs ?? room.startedAtMs)) / 1000)
      )
    : 0;
  const declinedEntries = Array.from(room.declinedByNames.entries());
  const wasDeclined = !answered && declinedEntries.length > 0;
  return {
    roomId: room.roomId,
    conversationId: room.conversationId,
    meetingId: room.meetingId,
    title: room.title,
    mode: room.mode,
    logMessageId: room.logMessageId,
    status: answered ? "ended" : wasDeclined ? "declined" : "missed",
    durationSec,
    participantsCount: uniqueCount,
    declinedByName: wasDeclined
      ? declinedEntries.map(([, name]) => name).join(", ")
      : undefined,
    declinedById:
      wasDeclined && declinedEntries.length === 1
        ? declinedEntries[0][0]
        : undefined,
  };
}

/** Evicts peers whose heartbeat stopped (e.g. crashed browser tab). */
export function pruneStalePeers(
  notifyMemberIds?: (convId: string) => Promise<string[]>
) {
  const now = Date.now();
  const map = roomsMap();

  for (const [roomId, room] of map.entries()) {
    const evicted: string[] = [];
    for (const [peerId, peer] of room.participants.entries()) {
      if (now - peer.lastSeenAt > PEER_STALE_MS) {
        room.participants.delete(peerId);
        evicted.push(peerId);
      }
    }

    if (evicted.length > 0) {
      const remainingUserIds = Array.from(room.participants.values()).map(
        (p) => p.userId
      );
      for (const peerId of evicted) {
        if (remainingUserIds.length > 0) {
          emitChatEvent(remainingUserIds, {
            kind: "call-peer-left",
            roomId,
            peerId,
          } satisfies ChatStreamEvent);
        }
      }
      const isEmpty = room.participants.size === 0;
      if (isEmpty) {
        map.delete(roomId);
        const ended = buildEndedMeta(room);
        globalForCalls.__taskgarCallEndHandler?.(ended);
      }
      if (notifyMemberIds) {
        void notifyMemberIds(room.conversationId).then((memberIds) => {
          emitChatEvent(memberIds, {
            kind: "call-room-update",
            roomId,
            conversationId: room.conversationId,
            room: isEmpty ? null : toRoomSummary(room),
          } satisfies ChatStreamEvent);
        });
      }
    }
  }
}

export function listActiveCallRoomsForConversations(
  conversationIds: Set<string>
): CallRoomSummaryDTO[] {
  pruneStalePeers();
  const out: CallRoomSummaryDTO[] = [];
  for (const room of roomsMap().values()) {
    if (conversationIds.has(room.conversationId) && room.participants.size > 0) {
      out.push(toRoomSummary(room));
    }
  }
  return out;
}

export function getCallRoom(roomId: string): InternalCallRoom | undefined {
  pruneStalePeers();
  return roomsMap().get(roomId);
}

export function setCallLogMessageId(roomId: string, messageId: string) {
  const room = roomsMap().get(roomId);
  if (room) {
    room.logMessageId = messageId;
  }
}

export function joinCallRoom(params: {
  roomId: string;
  conversationId: string;
  meetingId: string | null;
  title: string;
  mode: "video" | "audio";
  peer: Omit<CallParticipantDTO, "joinedAt">;
}): {
  room: CallRoomSummaryDTO;
  existingPeers: CallParticipantDTO[];
  evictedPeerIds: string[];
  isNewRoom: boolean;
  joinedPeer: CallParticipantDTO;
  logMessageId: string | null;
  mode: "video" | "audio";
  uniqueParticipantsCount: number;
  newlyAnswered: boolean;
} {
  pruneStalePeers();
  const map = roomsMap();
  let room = map.get(params.roomId);
  const isNewRoom = !room || room.participants.size === 0;

  if (!room) {
    const now = Date.now();
    room = {
      roomId: params.roomId,
      conversationId: params.conversationId,
      meetingId: params.meetingId,
      title: params.title,
      mode: params.mode,
      startedAt: new Date(now).toISOString(),
      startedAtMs: now,
      answeredAtMs: null,
      startedById: params.peer.userId,
      logMessageId: null,
      joinedUserIds: new Set(),
      declinedByNames: new Map(),
      participants: new Map(),
    };
    map.set(params.roomId, room);
  }

  // Evict any ghost/duplicate peer sessions belonging to the same user in this room
  // (e.g. after a page refresh or fast reconnect before the previous tab timed out)
  const evictedPeerIds: string[] = [];
  for (const [existingPeerId, existingPeer] of room.participants.entries()) {
    if (
      existingPeerId === params.peer.peerId ||
      existingPeer.userId === params.peer.userId
    ) {
      room.participants.delete(existingPeerId);
      if (existingPeerId !== params.peer.peerId) {
        evictedPeerIds.push(existingPeerId);
      }
    }
  }

  const existingPeers = Array.from(room.participants.values()).map(
    toParticipantDTO
  );

  const participant: InternalParticipant = {
    ...params.peer,
    joinedAt: new Date().toISOString(),
    lastSeenAt: Date.now(),
  };
  room.participants.set(params.peer.peerId, participant);

  const hadTwoBefore = room.joinedUserIds.size >= 2;
  room.joinedUserIds.add(params.peer.userId);
  const newlyAnswered = !hadTwoBefore && room.joinedUserIds.size >= 2;
  if (newlyAnswered && room.answeredAtMs === null) {
    room.answeredAtMs = Date.now();
  }

  return {
    room: toRoomSummary(room),
    existingPeers,
    evictedPeerIds,
    isNewRoom,
    joinedPeer: toParticipantDTO(participant),
    logMessageId: room.logMessageId,
    mode: room.mode,
    uniqueParticipantsCount: room.joinedUserIds.size,
    newlyAnswered,
  };
}

export function updateCallPeerMedia(
  roomId: string,
  peerId: string,
  patch: {
    micOn?: boolean;
    camOn?: boolean;
    screenOn?: boolean;
    handRaised?: boolean;
  }
): {
  room: CallRoomSummaryDTO;
  peer: CallParticipantDTO;
  otherUserIds: string[];
} | null {
  const room = roomsMap().get(roomId);
  if (!room) return null;
  const peer = room.participants.get(peerId);
  if (!peer) return null;

  if (typeof patch.micOn === "boolean") peer.micOn = patch.micOn;
  if (typeof patch.camOn === "boolean") peer.camOn = patch.camOn;
  if (typeof patch.screenOn === "boolean") peer.screenOn = patch.screenOn;
  if (typeof patch.handRaised === "boolean") peer.handRaised = patch.handRaised;
  peer.lastSeenAt = Date.now();

  const otherUserIds = Array.from(room.participants.values())
    .filter((p) => p.peerId !== peerId)
    .map((p) => p.userId);

  return {
    room: toRoomSummary(room),
    peer: toParticipantDTO(peer),
    otherUserIds,
  };
}

export function touchCallPeer(roomId: string, peerId: string): boolean {
  const room = roomsMap().get(roomId);
  if (!room) return false;
  const peer = room.participants.get(peerId);
  if (!peer) return false;
  peer.lastSeenAt = Date.now();
  return true;
}

export function leaveCallRoom(
  roomId: string,
  peerId: string
): {
  conversationId: string;
  room: CallRoomSummaryDTO | null;
  remainingUserIds: string[];
  ended: EndedCallMeta | null;
} | null {
  const map = roomsMap();
  const room = map.get(roomId);
  if (!room) return null;
  if (!room.participants.has(peerId)) return null;

  room.participants.delete(peerId);
  const remainingUserIds = Array.from(room.participants.values()).map(
    (p) => p.userId
  );

  if (room.participants.size === 0) {
    map.delete(roomId);
    return {
      conversationId: room.conversationId,
      room: null,
      remainingUserIds: [],
      ended: buildEndedMeta(room),
    };
  }

  return {
    conversationId: room.conversationId,
    room: toRoomSummary(room),
    remainingUserIds,
    ended: null,
  };
}

export function declineCallRoom(
  roomId: string,
  decliner: { id: string; name: string },
  isDirect: boolean
): {
  conversationId: string;
  activeUserIds: string[];
  endedCall: boolean;
  ended: EndedCallMeta | null;
} | null {
  const map = roomsMap();
  const room = map.get(roomId);
  if (!room || room.participants.size === 0) return null;

  room.declinedByNames.set(decliner.id, decliner.name);
  const activeUserIds = Array.from(room.participants.values()).map(
    (p) => p.userId
  );

  // In a 1:1 direct call (or if no one else has answered yet in a DM),
  // declining immediately ends the call for the caller too.
  const shouldEnd = isDirect && room.joinedUserIds.size <= 1;
  if (shouldEnd) {
    map.delete(roomId);
    return {
      conversationId: room.conversationId,
      activeUserIds,
      endedCall: true,
      ended: {
        ...buildEndedMeta(room),
        status: "declined",
        declinedByName: decliner.name,
        declinedById: decliner.id,
      },
    };
  }

  return {
    conversationId: room.conversationId,
    activeUserIds,
    endedCall: false,
    ended: null,
  };
}
