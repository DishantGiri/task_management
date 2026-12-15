import { NextRequest, NextResponse } from "next/server";
import { unlink } from "fs/promises";
import path from "path";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { isValidGroupAvatarUrl } from "@/lib/avatar";
import {
  broadcastConversation,
  countUnread,
  emitToMembers,
  getMemberConversation,
  postSystemMessage,
  serializeConversation,
} from "@/lib/chat/server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const row = await getMemberConversation(id, user.id);
  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const me = row.members.find((m) => m.userId === user.id)!;
  const unread = await countUnread(row.id, user.id, me.lastReadAt);
  return NextResponse.json({ data: serializeConversation(row, user.id, unread) });
}

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .refine(isValidGroupAvatarUrl, "Invalid group avatar URL")
    .nullable()
    .optional(),
  addMemberIds: z.array(z.string().min(1)).optional(),
  removeMemberId: z.string().min(1).optional(),
  promoteMemberId: z.string().min(1).optional(),
  muted: z.boolean().optional(),
  pinned: z.boolean().optional(),
  /** Mark unread starting at this message (Google Chat "Mark as unread"). */
  markUnreadFromMessageId: z.string().min(1).optional(),
});

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const row = await getMemberConversation(id, user.id);
  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const input = parsed.data;
  const me = row.members.find((m) => m.userId === user.id)!;

  // Mute, pin and unread are personal and allowed everywhere.
  if (typeof input.muted === "boolean") {
    await prisma.chatMember.update({
      where: { id: me.id },
      data: { isMuted: input.muted },
    });
  }
  if (typeof input.pinned === "boolean") {
    await prisma.chatMember.update({
      where: { id: me.id },
      data: { pinnedAt: input.pinned ? new Date() : null },
    });
  }
  if (input.markUnreadFromMessageId) {
    const target = await prisma.chatMessage.findFirst({
      where: { id: input.markUnreadFromMessageId, conversationId: id },
      select: { createdAt: true },
    });
    if (target) {
      await prisma.chatMember.update({
        where: { id: me.id },
        data: { lastReadAt: new Date(target.createdAt.getTime() - 1) },
      });
    }
  }

  const wantsGroupChange =
    input.name !== undefined ||
    input.description !== undefined ||
    input.color !== undefined ||
    input.avatarUrl !== undefined ||
    input.addMemberIds?.length ||
    input.removeMemberId ||
    input.promoteMemberId;

  if (wantsGroupChange) {
    if (row.type !== "GROUP") {
      return NextResponse.json(
        { error: "Only group chats can be edited" },
        { status: 400 }
      );
    }
    const isAdmin = me.role === "ADMIN";
    const removedIds: string[] = [];

    if (
      input.name !== undefined ||
      input.description !== undefined ||
      input.color !== undefined ||
      input.avatarUrl !== undefined
    ) {
      await prisma.chatConversation.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description || null }
            : {}),
          ...(input.color !== undefined ? { color: input.color } : {}),
          ...(input.avatarUrl !== undefined
            ? { avatarUrl: input.avatarUrl || null }
            : {}),
        },
      });
      if (input.name !== undefined && input.name !== row.name) {
        await postSystemMessage(
          id,
          user.id,
          `${user.name} renamed the group to "${input.name}"`
        );
      }
      if (
        input.avatarUrl !== undefined &&
        (input.avatarUrl || null) !== (row.avatarUrl || null)
      ) {
        await postSystemMessage(
          id,
          user.id,
          input.avatarUrl
            ? `${user.name} updated the group avatar`
            : `${user.name} removed the group avatar`
        );
      }
    }

    if (input.addMemberIds?.length) {
      const existingIds = new Set(row.members.map((m) => m.userId));
      const toAdd = await prisma.user.findMany({
        where: {
          id: { in: input.addMemberIds.filter((x) => !existingIds.has(x)) },
          status: "ACTIVE",
        },
        select: { id: true, name: true },
      });
      if (toAdd.length) {
        await prisma.chatMember.createMany({
          data: toAdd.map((u) => ({ conversationId: id, userId: u.id })),
          skipDuplicates: true,
        });
        await postSystemMessage(
          id,
          user.id,
          `${user.name} added ${toAdd.map((u) => u.name).join(", ")}`
        );
      }
    }

    if (input.removeMemberId && input.removeMemberId !== user.id) {
      if (!isAdmin) {
        return NextResponse.json(
          { error: "Only group admins can remove people" },
          { status: 403 }
        );
      }
      const target = row.members.find((m) => m.userId === input.removeMemberId);
      if (target) {
        await prisma.chatMember.delete({ where: { id: target.id } });
        removedIds.push(target.userId);
        await postSystemMessage(
          id,
          user.id,
          `${user.name} removed ${target.user.name}`
        );
      }
    }

    if (input.promoteMemberId) {
      if (!isAdmin) {
        return NextResponse.json(
          { error: "Only group admins can do that" },
          { status: 403 }
        );
      }
      const target = row.members.find((m) => m.userId === input.promoteMemberId);
      if (target && target.role !== "ADMIN") {
        await prisma.chatMember.update({
          where: { id: target.id },
          data: { role: "ADMIN" },
        });
        await postSystemMessage(
          id,
          user.id,
          `${user.name} made ${target.user.name} an admin`
        );
      }
    }

    await broadcastConversation(id, removedIds);
  } else {
    await broadcastConversation(id);
  }

  const fresh = await getMemberConversation(id, user.id);
  if (!fresh) {
    return NextResponse.json({ data: null });
  }
  const freshMe = fresh.members.find((m) => m.userId === user.id)!;
  const unread = await countUnread(id, user.id, freshMe.lastReadAt);
  return NextResponse.json({ data: serializeConversation(fresh, user.id, unread) });
}

function resolveUploadPath(storagePath: string): string | null {
  const resolved = path.resolve(process.cwd(), storagePath);
  const root = path.resolve(process.cwd(), "uploads");
  return resolved.startsWith(root + path.sep) ? resolved : null;
}

/**
 * Leave a group chat, OR permanently delete the entire conversation (`?mode=delete`).
 * - Direct messages: either participant can permanently delete the conversation.
 * - Group chats: default leaves the group (last person out deletes it);
 *   `?mode=delete` permanently deletes the group for all members (group ADMIN or workspace ADMIN).
 */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const row = await getMemberConversation(id, user.id);
  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const mode = request.nextUrl.searchParams.get("mode");
  const me = row.members.find((m) => m.userId === user.id)!;
  const allMemberIds = row.members.map((m) => m.userId);
  const wantsFullDelete = mode === "delete" || row.type === "DIRECT";

  if (wantsFullDelete) {
    if (
      row.type === "GROUP" &&
      me.role !== "ADMIN" &&
      user.role !== "ADMIN"
    ) {
      return NextResponse.json(
        { error: "Only group admins can delete the entire group" },
        { status: 403 }
      );
    }

    const attachments = await prisma.chatAttachment.findMany({
      where: { conversationId: id },
      select: { storagePath: true },
    });

    await prisma.chatConversation.delete({ where: { id } });

    // Best-effort cleanup of uploaded chat files on disk
    void Promise.all(
      attachments.map(async (att) => {
        const filePath = resolveUploadPath(att.storagePath);
        if (filePath) {
          await unlink(filePath).catch(() => {});
        }
      })
    );

    emitToMembers(allMemberIds, {
      kind: "conversation-removed",
      conversationId: id,
    });
    return NextResponse.json({ ok: true, deleted: true });
  }

  const remaining = row.members.filter((m) => m.userId !== user.id);

  if (remaining.length === 0) {
    const attachments = await prisma.chatAttachment.findMany({
      where: { conversationId: id },
      select: { storagePath: true },
    });
    await prisma.chatConversation.delete({ where: { id } });
    void Promise.all(
      attachments.map(async (att) => {
        const filePath = resolveUploadPath(att.storagePath);
        if (filePath) {
          await unlink(filePath).catch(() => {});
        }
      })
    );
    emitToMembers([user.id], { kind: "conversation-removed", conversationId: id });
    return NextResponse.json({ ok: true, deleted: true });
  }

  await prisma.chatMember.delete({ where: { id: me.id } });
  // Keep at least one admin in the group.
  if (me.role === "ADMIN" && !remaining.some((m) => m.role === "ADMIN")) {
    await prisma.chatMember.update({
      where: { id: remaining[0].id },
      data: { role: "ADMIN" },
    });
  }
  await postSystemMessage(id, user.id, `${user.name} left the group`);
  await broadcastConversation(id, [user.id]);

  return NextResponse.json({ ok: true });
}
