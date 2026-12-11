import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { isValidGroupAvatarUrl } from "@/lib/avatar";
import {
  CHAT_CONVERSATION_INCLUDE,
  GROUP_COLORS,
  broadcastConversation,
  countUnread,
  directKeyFor,
  serializeConversation,
} from "@/lib/chat/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await prisma.chatConversation.findMany({
    where: { members: { some: { userId: user.id } } },
    include: CHAT_CONVERSATION_INCLUDE,
    orderBy: { lastMessageAt: "desc" },
    take: 200,
  });

  const data = await Promise.all(
    rows.map(async (row) => {
      const me = row.members.find((m) => m.userId === user.id)!;
      const unread = await countUnread(row.id, user.id, me.lastReadAt);
      return serializeConversation(row, user.id, unread);
    })
  );

  return NextResponse.json({ data });
}

const createSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("DIRECT"), userId: z.string().min(1) }),
  z.object({
    type: z.literal("GROUP"),
    name: z.string().trim().min(1, "Group name is required").max(120),
    description: z.string().trim().max(500).optional(),
    memberIds: z.array(z.string().min(1)).min(1, "Pick at least one person"),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    avatarUrl: z
      .string()
      .trim()
      .max(500)
      .refine(isValidGroupAvatarUrl, "Invalid group avatar URL")
      .nullable()
      .optional(),
  }),
]);

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 }
    );
  }
  const input = parsed.data;

  if (input.type === "DIRECT") {
    if (input.userId === user.id) {
      return NextResponse.json(
        { error: "You can't start a chat with yourself" },
        { status: 400 }
      );
    }
    const other = await prisma.user.findFirst({
      where: { id: input.userId, status: "ACTIVE" },
      select: { id: true },
    });
    if (!other) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const directKey = directKeyFor(user.id, other.id);
    const existing = await prisma.chatConversation.findUnique({
      where: { directKey },
      include: CHAT_CONVERSATION_INCLUDE,
    });
    if (existing) {
      const me = existing.members.find((m) => m.userId === user.id);
      const unread = me
        ? await countUnread(existing.id, user.id, me.lastReadAt)
        : 0;
      return NextResponse.json({
        data: serializeConversation(existing, user.id, unread),
      });
    }

    const created = await prisma.chatConversation.create({
      data: {
        type: "DIRECT",
        directKey,
        createdById: user.id,
        members: {
          create: [
            { userId: user.id, role: "ADMIN" },
            { userId: other.id, role: "ADMIN" },
          ],
        },
      },
      include: CHAT_CONVERSATION_INCLUDE,
    });
    // The other side sees the DM only once a message arrives (avoids empty threads).
    return NextResponse.json(
      { data: serializeConversation(created, user.id, 0) },
      { status: 201 }
    );
  }

  const memberIds = Array.from(
    new Set(input.memberIds.filter((id) => id !== user.id))
  );
  const validMembers = await prisma.user.findMany({
    where: { id: { in: memberIds }, status: "ACTIVE" },
    select: { id: true },
  });
  if (validMembers.length === 0) {
    return NextResponse.json(
      { error: "Pick at least one active teammate" },
      { status: 400 }
    );
  }

  const color =
    input.color ??
    GROUP_COLORS[Math.floor(Math.random() * GROUP_COLORS.length)];

  const created = await prisma.chatConversation.create({
    data: {
      type: "GROUP",
      name: input.name,
      description: input.description || null,
      color,
      avatarUrl: input.avatarUrl || null,
      createdById: user.id,
      members: {
        create: [
          { userId: user.id, role: "ADMIN" },
          ...validMembers.map((m) => ({ userId: m.id, role: "MEMBER" as const })),
        ],
      },
      messages: {
        create: {
          senderId: user.id,
          type: "SYSTEM",
          content: `${user.name} created the group "${input.name}"`,
        },
      },
    },
    include: CHAT_CONVERSATION_INCLUDE,
  });

  await broadcastConversation(created.id);

  return NextResponse.json(
    { data: serializeConversation(created, user.id, 0) },
    { status: 201 }
  );
}
