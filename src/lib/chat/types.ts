export type ChatConversationKind = "DIRECT" | "GROUP";

export interface ChatUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  designation: string | null;
  email?: string;
  departmentName?: string | null;
}

export interface ChatMemberDTO {
  userId: string;
  role: "ADMIN" | "MEMBER";
  lastReadAt: string;
  user: ChatUser;
}

export interface ChatAttachmentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  url: string;
}

export interface ChatReactionDTO {
  id: string;
  emoji: string;
  userId: string;
  user: { id: string; name: string };
}

export type ChatMeetingResponse = "GOING" | "MAYBE" | "DECLINED";

export interface ChatMeetingDTO {
  id: string;
  conversationId: string;
  createdById: string;
  title: string;
  description: string | null;
  startsAt: string;
  durationMin: number;
  link: string | null;
  remindMinutes: number;
  cancelledAt: string | null;
  rsvps: {
    userId: string;
    response: ChatMeetingResponse;
    user: { id: string; name: string; avatarUrl: string | null };
  }[];
}

export interface ChatMessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  type: "TEXT" | "SYSTEM" | "MEETING";
  content: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  sender: ChatUser;
  attachments: ChatAttachmentDTO[];
  reactions: ChatReactionDTO[];
  pinnedAt: string | null;
  pinnedBy: { id: string; name: string } | null;
  meeting: ChatMeetingDTO | null;
  replyTo: {
    id: string;
    content: string;
    deletedAt: string | null;
    sender: { id: string; name: string };
  } | null;
  /** Client-only: optimistic message awaiting server confirmation */
  pending?: boolean;
  failed?: boolean;
  clientId?: string;
  /** Client-only: mentions to send with the message */
  mentionIds?: string[];
  mentionAll?: boolean;
}

export interface ChatConversationDTO {
  id: string;
  type: ChatConversationKind;
  name: string | null;
  description: string | null;
  color: string;
  avatarUrl: string | null;
  createdById: string;
  lastMessageAt: string;
  createdAt: string;
  members: ChatMemberDTO[];
  lastMessage: ChatMessageDTO | null;
  unreadCount: number;
  isMuted: boolean;
  /** When I pinned this conversation to the top of my list. */
  pinnedAt: string | null;
  myRole: "ADMIN" | "MEMBER";
}

export interface CallParticipantDTO {
  peerId: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  handRaised?: boolean;
  joinedAt: string;
}

export interface CallRoomSummaryDTO {
  roomId: string;
  conversationId: string;
  meetingId: string | null;
  title: string;
  startedAt: string;
  startedById: string;
  participants: CallParticipantDTO[];
}

export type CallSignalType = "offer" | "answer" | "ice";

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export type ChatStreamEvent =
  | { kind: "message"; message: ChatMessageDTO }
  | { kind: "message-updated"; message: ChatMessageDTO }
  | { kind: "conversation"; conversation: ChatConversationDTO }
  | { kind: "conversation-removed"; conversationId: string }
  | {
      kind: "read";
      conversationId: string;
      userId: string;
      lastReadAt: string;
    }
  | {
      kind: "poke";
      id: string;
      from: { id: string; name: string; avatarUrl: string | null };
      /** Set when the whole group was poked. */
      group?: { id: string; name: string; color: string } | null;
      at: string;
    }
  | {
      kind: "meeting-reminder";
      phase: "soon" | "now";
      meeting: ChatMeetingDTO;
      conversationTitle: string;
    }
  | {
      kind: "typing";
      conversationId: string;
      user: { id: string; name: string };
    }
  | {
      kind: "call-room-update";
      roomId: string;
      conversationId: string;
      room: CallRoomSummaryDTO | null;
    }
  | {
      kind: "call-incoming";
      room: CallRoomSummaryDTO;
      from: { id: string; name: string; avatarUrl: string | null };
      audioOnly: boolean;
    }
  | {
      kind: "call-peer-joined";
      roomId: string;
      peer: CallParticipantDTO;
    }
  | {
      kind: "call-peer-left";
      roomId: string;
      peerId: string;
    }
  | {
      kind: "call-peer-updated";
      roomId: string;
      peer: CallParticipantDTO;
    }
  | {
      kind: "call-signal";
      roomId: string;
      fromPeerId: string;
      toPeerId: string;
      signalType: CallSignalType;
      payload: unknown;
    }
  | {
      kind: "call-declined";
      roomId: string;
      conversationId: string;
      declinedBy: { id: string; name: string };
      endedCall: boolean;
    };
