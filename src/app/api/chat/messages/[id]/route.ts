import { NextRequest, NextResponse } from "next/server";
import { unlink } from "fs/promises";
import path from "path";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import {
  CHAT_MESSAGE_INCLUDE,
  emitToMembers,
  serializeMessage,
} from "@/lib/chat/server";
import { encryptChatContent } from "@/lib/chat/crypto";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function loadOwnMessage(id: string, userId: string) {
  return prisma.chatMessage.findFirst({
    where: { id, senderId: userId, type: "TEXT", deletedAt: null },
    select: {
      id: true,
      conversationId: true,
      attachments: { select: { id: true, storagePath: true } },
    },
  });
}

async function fanOut(messageId: string, conversationId: string) {
  const row = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    include: CHAT_MESSAGE_INCLUDE,
  });
  if (!row) return null;
  const message = serializeMessage(row);
  const members = await prisma.chatMember.findMany({
    where: { conversationId },
    select: { userId: true },
  });
  emitToMembers(
    members.map((m) => m.userId),
    { kind: "message-updated", message }
  );
  return message;
}

const patchSchema = z.object({
  content: z.string().trim().min(1).max(4000),
});

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const own = await loadOwnMessage(id, user.id);
  if (!own) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid message" }, { status: 400 });
  }
  await prisma.chatMessage.update({
    where: { id },
    data: {
      content: encryptChatContent(parsed.data.content),
      editedAt: new Date(),
    },
  });
  const message = await fanOut(id, own.conversationId);
  return NextResponse.json({ data: message });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const own = await loadOwnMessage(id, user.id);
  if (!own) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Permanently wipe message content, unpin, clear reactions, and remove attachment records
  await prisma.$transaction([
    prisma.chatReaction.deleteMany({ where: { messageId: id } }),
    prisma.chatAttachment.deleteMany({ where: { messageId: id } }),
    prisma.chatMessage.update({
      where: { id },
      data: {
        content: "",
        deletedAt: new Date(),
        pinnedAt: null,
        pinnedById: null,
      },
    }),
  ]);

  // Also purge uploaded attachment files from disk
  for (const att of own.attachments) {
    try {
      const fullPath = path.isAbsolute(att.storagePath)
        ? att.storagePath
        : path.join(process.cwd(), att.storagePath);
      await unlink(fullPath);
    } catch {
      // Ignore if file already removed from disk
    }
  }

  const message = await fanOut(id, own.conversationId);
  return NextResponse.json({ data: message });
}
