import { prisma } from "@/lib/prisma";

/** The message, if the user is a member of its conversation. */
export async function getAccessibleMessage(messageId: string, userId: string) {
  return prisma.chatMessage.findFirst({
    where: {
      id: messageId,
      conversation: { members: { some: { userId } } },
    },
    select: {
      id: true,
      conversationId: true,
      type: true,
      deletedAt: true,
      pinnedAt: true,
      content: true,
    },
  });
}
