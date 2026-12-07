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

export interface ChatMessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  type: "TEXT" | "SYSTEM";
  content: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  sender: ChatUser;
  attachments: ChatAttachmentDTO[];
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
  createdById: string;
  lastMessageAt: string;
  createdAt: string;
  members: ChatMemberDTO[];
  lastMessage: ChatMessageDTO | null;
  unreadCount: number;
  isMuted: boolean;
  myRole: "ADMIN" | "MEMBER";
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
      kind: "typing";
      conversationId: string;
      user: { id: string; name: string };
    };
