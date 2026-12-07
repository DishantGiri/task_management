import { prisma } from "@/lib/prisma";
import { emitChatEvent } from "@/lib/notifications/emitter";
import type {
  ChatConversationDTO,
  ChatMessageDTO,
  ChatStreamEvent,
} from "@/lib/chat/types";
import type { Prisma } from "@prisma/client";

export const CHAT_USER_SELECT = {
  id: true,
  name: true,
  avatarUrl: true,
  designation: true,
} as const;

export const CHAT_ATTACHMENT_SELECT = {
  id: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
} as const;

export const CHAT_MESSAGE_INCLUDE = {
  sender: { select: CHAT_USER_SELECT },
  attachments: {
    select: CHAT_ATTACHMENT_SELECT,
    orderBy: { createdAt: "asc" },
  },
  replyTo: {
    select: {
      id: true,
      content: true,
      deletedAt: true,
      sender: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.ChatMessageInclude;

export const CHAT_CONVERSATION_INCLUDE = {
  members: {
    include: { user: { select: CHAT_USER_SELECT } },
    orderBy: { joinedAt: "asc" },
  },
  messages: {
    orderBy: { createdAt: "desc" },
    take: 1,
    include: CHAT_MESSAGE_INCLUDE,
  },
} satisfies Prisma.ChatConversationInclude;

type MessageRow = Prisma.ChatMessageGetPayload<{
  include: typeof CHAT_MESSAGE_INCLUDE;
}>;
type ConversationRow = Prisma.ChatConversationGetPayload<{
  include: typeof CHAT_CONVERSATION_INCLUDE;
}>;

export const GROUP_COLORS = [
  "#B55E27",
  "#3B7DD8",
  "#229A63",
  "#8B5CF6",
  "#C27D1A",
  "#2D86A8",
  "#C2416B",
  "#4673B8",
];

export function directKeyFor(a: string, b: string): string {
  return [a, b].sort().join(":");
}

export function serializeMessage(row: MessageRow): ChatMessageDTO {
  const deleted = Boolean(row.deletedAt);
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    type: row.type,
    content: deleted ? "" : row.content,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    sender: row.sender,
    attachments: deleted
      ? []
      : row.attachments.map((a) => ({
          ...a,
          url: `/api/chat/attachments/${a.id}`,
        })),
    replyTo: row.replyTo
      ? {
          id: row.replyTo.id,
          content: row.replyTo.deletedAt ? "" : row.replyTo.content.slice(0, 200),
          deletedAt: row.replyTo.deletedAt?.toISOString() ?? null,
          sender: row.replyTo.sender,
        }
      : null,
  };
}

export function serializeConversation(
  row: ConversationRow,
  viewerId: string,
  unreadCount: number
): ChatConversationDTO {
  const me = row.members.find((m) => m.userId === viewerId);
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    description: row.description,
    color: row.color,
    createdById: row.createdById,
    lastMessageAt: row.lastMessageAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    members: row.members.map((m) => ({
      userId: m.userId,
      role: m.role,
      lastReadAt: m.lastReadAt.toISOString(),
      user: m.user,
    })),
    lastMessage: row.messages[0] ? serializeMessage(row.messages[0]) : null,
    unreadCount,
    isMuted: me?.isMuted ?? false,
    myRole: me?.role ?? "MEMBER",
  };
}

export async function countUnread(
  conversationId: string,
  userId: string,
  lastReadAt: Date
): Promise<number> {
  return prisma.chatMessage.count({
    where: {
      conversationId,
      createdAt: { gt: lastReadAt },
      senderId: { not: userId },
      deletedAt: null,
    },
  });
}

/** Loads a conversation only if the viewer is a member. */
export async function getMemberConversation(
  conversationId: string,
  userId: string
) {
  return prisma.chatConversation.findFirst({
    where: { id: conversationId, members: { some: { userId } } },
    include: CHAT_CONVERSATION_INCLUDE,
  });
}

/** Sends each member their own view of the conversation (unread, role, mute). */
export async function broadcastConversation(
  conversationId: string,
  extraRecipients: string[] = []
): Promise<void> {
  const row = await prisma.chatConversation.findUnique({
    where: { id: conversationId },
    include: CHAT_CONVERSATION_INCLUDE,
  });
  if (!row) return;
  await Promise.all(
    row.members.map(async (m) => {
      const unread = await countUnread(row.id, m.userId, m.lastReadAt);
      emitChatEvent([m.userId], {
        kind: "conversation",
        conversation: serializeConversation(row, m.userId, unread),
      } satisfies ChatStreamEvent);
    })
  );
  const memberIds = new Set(row.members.map((m) => m.userId));
  const removed = extraRecipients.filter((id) => !memberIds.has(id));
  if (removed.length) {
    emitChatEvent(removed, {
      kind: "conversation-removed",
      conversationId,
    } satisfies ChatStreamEvent);
  }
}

export async function postSystemMessage(
  conversationId: string,
  actorId: string,
  content: string
): Promise<void> {
  const now = new Date();
  const row = await prisma.chatMessage.create({
    data: { conversationId, senderId: actorId, type: "SYSTEM", content },
    include: CHAT_MESSAGE_INCLUDE,
  });
  await prisma.chatConversation.update({
    where: { id: conversationId },
    data: { lastMessageAt: now },
  });
  const members = await prisma.chatMember.findMany({
    where: { conversationId },
    select: { userId: true },
  });
  emitChatEvent(
    members.map((m) => m.userId),
    { kind: "message", message: serializeMessage(row) } satisfies ChatStreamEvent
  );
}

export function emitToMembers(
  memberIds: string[],
  event: ChatStreamEvent
): void {
  emitChatEvent(memberIds, event);
}
