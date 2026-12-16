import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createNotification, getCurrentUser } from "@/lib/permissions";
import {
  CHAT_MESSAGE_INCLUDE,
  emitToMembers,
  serializeMessage,
} from "@/lib/chat/server";
import { encryptChatContent } from "@/lib/chat/crypto";
import { getChatOnlineUserIds } from "@/lib/notifications/emitter";
import { sendWebPushToUser } from "@/lib/notifications/web-push";

/** Short, plain-text line for a push notification about a chat message. */
function pushPreview(content: string, attachmentCount: number, imageCount: number): string {
  if (/^\[post:[^\]]+\]/.test(content) || / shared a post by /.test(content)) {
    return "Shared a post";
  }
  const text = content
    .replace(/\[(gif|sticker):[^\]]+\]/g, (_m, kind: string) => (kind === "gif" ? "GIF" : "Sticker"))
    .replace(/```[\s\S]*?```/g, "[code]")
    .replace(/[*_~`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text) return text.length > 140 ? `${text.slice(0, 137)}…` : text;
  if (attachmentCount === 0) return "New message";
  if (imageCount === attachmentCount) return imageCount === 1 ? "📷 Photo" : `📷 ${imageCount} photos`;
  return attachmentCount === 1 ? "📎 File" : `📎 ${attachmentCount} files`;
}

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function requireMembership(conversationId: string, userId: string) {
  return prisma.chatMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true },
  });
}

export async function GET(request: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  if (!(await requireMembership(id, user.id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const before = request.nextUrl.searchParams.get("before");
  const limit = Math.min(
    100,
    Math.max(10, Number(request.nextUrl.searchParams.get("limit")) || 40)
  );
  const beforeDate = before ? new Date(before) : null;

  const rows = await prisma.chatMessage.findMany({
    where: {
      conversationId: id,
      ...(beforeDate && !Number.isNaN(beforeDate.getTime())
        ? { createdAt: { lt: beforeDate } }
        : {}),
    },
    include: CHAT_MESSAGE_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).reverse();

  return NextResponse.json({ data: page.map(serializeMessage), hasMore });
}

const postSchema = z.object({
  content: z.string().trim().max(4000).default(""),
  attachmentIds: z.array(z.string().min(1)).max(10).optional(),
  replyToId: z.string().min(1).nullable().optional(),
  mentionIds: z.array(z.string().min(1)).max(100).optional(),
  mentionAll: z.boolean().optional(),
});

export async function POST(request: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const membership = await requireMembership(id, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid message" },
      { status: 400 }
    );
  }

  // Only this sender's not-yet-sent uploads in this conversation can be attached.
  const attachmentIds = parsed.data.attachmentIds?.length
    ? (
        await prisma.chatAttachment.findMany({
          where: {
            id: { in: parsed.data.attachmentIds },
            conversationId: id,
            uploaderId: user.id,
            messageId: null,
          },
          select: { id: true },
        })
      ).map((a) => a.id)
    : [];
  if (!parsed.data.content && attachmentIds.length === 0) {
    return NextResponse.json({ error: "Message is empty" }, { status: 400 });
  }

  let replyToId: string | null = null;
  if (parsed.data.replyToId) {
    const target = await prisma.chatMessage.findFirst({
      where: { id: parsed.data.replyToId, conversationId: id },
      select: { id: true },
    });
    replyToId = target?.id ?? null;
  }

  const now = new Date();
  const [row] = await prisma.$transaction([
    prisma.chatMessage.create({
      data: {
        conversationId: id,
        senderId: user.id,
        content: encryptChatContent(parsed.data.content),
        replyToId,
        createdAt: now,
        ...(attachmentIds.length
          ? { attachments: { connect: attachmentIds.map((aid) => ({ id: aid })) } }
          : {}),
      },
      include: CHAT_MESSAGE_INCLUDE,
    }),
    prisma.chatConversation.update({
      where: { id },
      data: { lastMessageAt: now },
    }),
    prisma.chatMember.update({
      where: { id: membership.id },
      data: { lastReadAt: now },
    }),
  ]);

  const message = serializeMessage(row);
  const members = await prisma.chatMember.findMany({
    where: { conversationId: id },
    select: { userId: true, isMuted: true },
  });
  emitToMembers(
    members.map((m) => m.userId),
    { kind: "message", message }
  );

  // @mentions → inbox notification with sound, desktop popup and web push.
  const memberIds = new Set(members.map((m) => m.userId));
  const requested = parsed.data.mentionAll
    ? Array.from(memberIds)
    : parsed.data.mentionIds ?? [];
  const mentioned = Array.from(new Set(requested)).filter(
    (uid) => uid !== user.id && memberIds.has(uid)
  );
  const conv = await prisma.chatConversation.findUnique({
    where: { id },
    select: { type: true, name: true },
  });
  if (mentioned.length) {
    const where = conv?.type === "GROUP" ? ` in ${conv.name ?? "a group"}` : "";
    const stripped = parsed.data.content
      .replace(/\[(gif|sticker):[^\]]+\]/g, (_m, kind: string) =>
        kind === "gif" ? "GIF" : "Sticker"
      )
      .trim();
    const text = stripped || "Sent an attachment";
    const preview = text.length > 140 ? `${text.slice(0, 137)}…` : text;
    void Promise.all(
      mentioned.map((uid) =>
        createNotification({
          userId: uid,
          actorId: user.id,
          type: "MENTION",
          title: `${user.name} mentioned you${where}`,
          message: preview,
          link: `/chat?c=${id}`,
        }).catch(() => null)
      )
    );
  }

  // Everyone else gets a browser push, so the message reaches them even with
  // no Taskquay tab open. Skipped for people with the app open (it alerts them
  // itself), for muted chats, and for anyone mentioned (they got one above).
  const online = new Set(getChatOnlineUserIds());
  const mentionedSet = new Set(mentioned);
  const pushTargets = members.filter(
    (m) =>
      m.userId !== user.id &&
      !m.isMuted &&
      !online.has(m.userId) &&
      !mentionedSet.has(m.userId)
  );
  if (pushTargets.length) {
    const isGroup = conv?.type === "GROUP";
    const title = isGroup ? `${user.name} in ${conv?.name ?? "a group"}` : user.name;
    const body = pushPreview(
      parsed.data.content,
      message.attachments.length,
      message.attachments.filter((a) => a.mimeType.startsWith("image/")).length
    );
    void Promise.all(
      pushTargets.map((m) =>
        sendWebPushToUser({
          userId: m.userId,
          // One notification per chat: a newer message replaces the older one.
          id: `chat-${id}`,
          title,
          body,
          link: `/chat?c=${id}`,
          category: "chat",
        }).catch(() => null)
      )
    );
  }

  return NextResponse.json({ data: message }, { status: 201 });
}
