import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createNotification, getCurrentUser } from "@/lib/permissions";
import { emitChatEvent } from "@/lib/notifications/emitter";
import { postSystemMessage } from "@/lib/chat/server";
import type { ChatStreamEvent } from "@/lib/chat/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One poke per sender → person every 30s, and per sender → group every 60s. */
const PERSON_COOLDOWN_MS = 30_000;
const GROUP_COOLDOWN_MS = 60_000;

const globalForPoke = globalThis as unknown as {
  __lakshyaPokeLog?: Map<string, number>;
};
function pokeLog(): Map<string, number> {
  if (!globalForPoke.__lakshyaPokeLog) globalForPoke.__lakshyaPokeLog = new Map();
  return globalForPoke.__lakshyaPokeLog;
}

/** Returns seconds left on the cooldown, or 0 and records the poke. */
function takeCooldown(key: string, windowMs: number): number {
  const log = pokeLog();
  const wait = windowMs - (Date.now() - (log.get(key) ?? 0));
  if (wait > 0) return Math.ceil(wait / 1000);
  log.set(key, Date.now());
  if (log.size > 5000) {
    const cutoff = Date.now() - GROUP_COOLDOWN_MS;
    for (const [k, t] of log) if (t < cutoff) log.delete(k);
  }
  return 0;
}

const schema = z.union([
  z.object({ userId: z.string().min(1) }),
  z.object({ conversationId: z.string().min(1) }),
]);

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const from = { id: user.id, name: user.name, avatarUrl: user.avatarUrl };

  /* ----------------------------- group poke ----------------------------- */
  if ("conversationId" in parsed.data) {
    const conv = await prisma.chatConversation.findFirst({
      where: {
        id: parsed.data.conversationId,
        type: "GROUP",
        members: { some: { userId: user.id } },
      },
      select: {
        id: true,
        name: true,
        color: true,
        members: {
          where: { userId: { not: user.id }, user: { status: "ACTIVE" } },
          select: { userId: true },
        },
      },
    });
    if (!conv) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }
    if (conv.members.length === 0) {
      return NextResponse.json(
        { error: "There's no one else in this group to buzz" },
        { status: 400 }
      );
    }

    const wait = takeCooldown(`${user.id}->group:${conv.id}`, GROUP_COOLDOWN_MS);
    if (wait) {
      return NextResponse.json(
        { error: `You just buzzed this group. Try again in ${wait}s.`, retryAfter: wait },
        { status: 429 }
      );
    }

    const groupName = conv.name ?? "a group";
    await postSystemMessage(conv.id, user.id, `${user.name} buzzed everyone ⚡`);

    await Promise.all(
      conv.members.map(async ({ userId }) => {
        const notif = await createNotification({
          userId,
          actorId: user.id,
          type: "POKE",
          title: `${user.name} buzzed everyone in ${groupName} ⚡`,
          message: "Open the group to see what's up",
          link: `/chat?c=${conv.id}`,
        }).catch(() => null);
        emitChatEvent([userId], {
          kind: "poke",
          id: notif?.id ?? `poke-${Date.now()}`,
          from,
          group: { id: conv.id, name: groupName, color: conv.color },
          at: new Date().toISOString(),
        } satisfies ChatStreamEvent);
      })
    );

    return NextResponse.json({ ok: true, poked: conv.members.length });
  }

  /* ----------------------------- person poke ---------------------------- */
  const targetId = parsed.data.userId;
  if (targetId === user.id) {
    return NextResponse.json({ error: "You can't buzz yourself" }, { status: 400 });
  }
  const target = await prisma.user.findFirst({
    where: { id: targetId, status: "ACTIVE" },
    select: { id: true, name: true },
  });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const wait = takeCooldown(`${user.id}->${target.id}`, PERSON_COOLDOWN_MS);
  if (wait) {
    return NextResponse.json(
      {
        error: `You just buzzed ${target.name.split(" ")[0]}. Try again in ${wait}s.`,
        retryAfter: wait,
      },
      { status: 429 }
    );
  }

  // Inbox entry + web push for when they're away. The open app plays the
  // poke sound from the realtime event below instead of the normal chime.
  const notif = await createNotification({
    userId: target.id,
    actorId: user.id,
    type: "POKE",
    title: `${user.name} buzzed you ⚡`,
    message: "Buzz them back?",
    link: null,
  }).catch(() => null);

  emitChatEvent([target.id], {
    kind: "poke",
    id: notif?.id ?? `poke-${Date.now()}`,
    from,
    group: null,
    at: new Date().toISOString(),
  } satisfies ChatStreamEvent);

  return NextResponse.json({ ok: true, poked: 1 });
}
