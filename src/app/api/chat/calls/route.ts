import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { emitChatEvent, getChatOnlineUserIds } from "@/lib/notifications/emitter";
import { sendWebPushToUser } from "@/lib/notifications/web-push";
import { encryptChatContent } from "@/lib/chat/crypto";
import {
  CHAT_MESSAGE_INCLUDE,
  broadcastMessageUpdate,
  serializeMessage,
} from "@/lib/chat/server";
import { encodeCallLogToken } from "@/lib/chat/call-log";
import {
  declineCallRoom,
  getCallRoom,
  getIceServers,
  joinCallRoom,
  leaveCallRoom,
  listActiveCallRoomsForConversations,
  registerCallEndHandler,
  setCallLogMessageId,
  touchCallPeer,
  updateCallPeerMedia,
  type EndedCallMeta,
} from "@/lib/chat/calls";
import type { ChatStreamEvent } from "@/lib/chat/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function finalizeCallLogMessage(ended: EndedCallMeta) {
  if (!ended.logMessageId) return;
  try {
    const content = encodeCallLogToken({
      roomId: ended.roomId,
      mode: ended.mode,
      status: ended.status,
      durationSec: ended.durationSec,
      participantsCount: ended.participantsCount,
      title: ended.title,
      meetingId: ended.meetingId,
      declinedByName: ended.declinedByName,
      declinedById: ended.declinedById,
    });
    await prisma.chatMessage.update({
      where: { id: ended.logMessageId },
      data: {
        content: encryptChatContent(content),
      },
    });
    await broadcastMessageUpdate(ended.logMessageId);
  } catch {
    // ignore if message was deleted
  }
}

registerCallEndHandler((ended) => {
  void finalizeCallLogMessage(ended);
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const memberships = await prisma.chatMember.findMany({
    where: { userId: user.id },
    select: { conversationId: true },
  });
  const convIds = new Set(memberships.map((m) => m.conversationId));
  const rooms = listActiveCallRoomsForConversations(convIds);

  return NextResponse.json({
    data: {
      rooms,
      iceServers: getIceServers(),
    },
  });
}

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("join"),
    roomId: z.string().min(3).max(160),
    conversationId: z.string().min(1),
    meetingId: z.string().min(1).nullable().optional(),
    title: z.string().trim().min(1).max(160),
    peerId: z.string().min(4).max(120),
    micOn: z.boolean().default(true),
    camOn: z.boolean().default(true),
    mode: z.enum(["video", "audio"]).optional(),
  }),
  z.object({
    action: z.literal("signal"),
    roomId: z.string().min(3).max(160),
    fromPeerId: z.string().min(4).max(120),
    toPeerId: z.string().min(4).max(120),
    signalType: z.enum(["offer", "answer", "ice"]),
    payload: z.unknown(),
  }),
  z.object({
    action: z.literal("media-state"),
    roomId: z.string().min(3).max(160),
    peerId: z.string().min(4).max(120),
    micOn: z.boolean().optional(),
    camOn: z.boolean().optional(),
    screenOn: z.boolean().optional(),
    handRaised: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("heartbeat"),
    roomId: z.string().min(3).max(160),
    peerId: z.string().min(4).max(120),
  }),
  z.object({
    action: z.literal("leave"),
    roomId: z.string().min(3).max(160),
    peerId: z.string().min(4).max(120),
  }),
  z.object({
    action: z.literal("decline"),
    roomId: z.string().min(3).max(160),
    conversationId: z.string().min(1),
  }),
]);

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid call payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;

  // Handle decline before peerId prefix check (decliner never joined the room)
  if (input.action === "decline") {
    const conv = await prisma.chatConversation.findFirst({
      where: {
        id: input.conversationId,
        members: { some: { userId: user.id } },
      },
      select: {
        id: true,
        type: true,
        members: { select: { userId: true } },
      },
    });
    if (!conv) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    const res = declineCallRoom(
      input.roomId,
      { id: user.id, name: user.name },
      conv.type === "DIRECT"
    );
    if (!res) {
      return NextResponse.json({ ok: true });
    }

    const memberIds = conv.members.map((m) => m.userId);
    if (res.activeUserIds.length > 0) {
      emitChatEvent(res.activeUserIds, {
        kind: "call-declined",
        roomId: input.roomId,
        conversationId: conv.id,
        declinedBy: { id: user.id, name: user.name },
        endedCall: res.endedCall,
      } satisfies ChatStreamEvent);
    }

    if (res.endedCall) {
      emitChatEvent(memberIds, {
        kind: "call-room-update",
        roomId: input.roomId,
        conversationId: conv.id,
        room: null,
      } satisfies ChatStreamEvent);
      if (res.ended) {
        await finalizeCallLogMessage(res.ended);
      }
    }

    return NextResponse.json({ ok: true, endedCall: res.endedCall });
  }

  const expectedPeerPrefix = `${user.id}:`;

  // Enforce peer ownership so no user can spoof another user's peerId
  const actorPeerId =
    input.action === "signal" ? input.fromPeerId : input.peerId;
  if (!actorPeerId.startsWith(expectedPeerPrefix)) {
    return NextResponse.json({ error: "Forbidden peerId" }, { status: 403 });
  }

  if (input.action === "join") {
    const conv = await prisma.chatConversation.findFirst({
      where: {
        id: input.conversationId,
        members: { some: { userId: user.id } },
      },
      select: {
        id: true,
        type: true,
        name: true,
        members: { select: { userId: true, isMuted: true } },
      },
    });
    if (!conv) {
      return NextResponse.json(
        { error: "Conversation not found" },
        { status: 404 }
      );
    }

    if (input.meetingId) {
      const meeting = await prisma.chatMeeting.findFirst({
        where: { id: input.meetingId, conversationId: conv.id },
        select: { id: true, cancelledAt: true },
      });
      if (!meeting || meeting.cancelledAt) {
        return NextResponse.json(
          { error: "Meeting is unavailable or cancelled" },
          { status: 404 }
        );
      }
    }

    const callMode: "video" | "audio" =
      input.mode ?? (input.camOn ? "video" : "audio");

    const {
      room,
      existingPeers,
      evictedPeerIds,
      isNewRoom,
      joinedPeer,
      logMessageId,
      mode: roomMode,
      uniqueParticipantsCount,
      newlyAnswered,
    } = joinCallRoom({
      roomId: input.roomId,
      conversationId: conv.id,
      meetingId: input.meetingId ?? null,
      title: input.title,
      mode: callMode,
      peer: {
        peerId: input.peerId,
        userId: user.id,
        name: user.name,
        avatarUrl: user.avatarUrl,
        micOn: input.micOn,
        camOn: input.camOn,
        screenOn: false,
      },
    });

    const memberIds = conv.members.map((m) => m.userId);
    const existingPeerUserIds = existingPeers.map((p) => p.userId);

    // Immediately drop any ghost duplicate peers for this user on other participants' screens
    if (evictedPeerIds.length > 0 && existingPeerUserIds.length > 0) {
      for (const oldPeerId of evictedPeerIds) {
        emitChatEvent(existingPeerUserIds, {
          kind: "call-peer-left",
          roomId: room.roomId,
          peerId: oldPeerId,
        } satisfies ChatStreamEvent);
      }
    }

    // Notify existing peers in the room to establish WebRTC peer connections
    if (existingPeers.length > 0) {
      emitChatEvent(existingPeerUserIds, {
        kind: "call-peer-joined",
        roomId: room.roomId,
        peer: joinedPeer,
      } satisfies ChatStreamEvent);
    }

    // Update live call badge for all conversation members
    emitChatEvent(memberIds, {
      kind: "call-room-update",
      roomId: room.roomId,
      conversationId: conv.id,
      room,
    } satisfies ChatStreamEvent);

    // Persist a call status message in chat when a new call begins
    if (isNewRoom) {
      try {
        const now = new Date();
        const token = encodeCallLogToken({
          roomId: room.roomId,
          mode: roomMode,
          status: "live",
          participantsCount: room.participants.length,
          title: room.title,
          meetingId: room.meetingId,
        });
        const msgRow = await prisma.chatMessage.create({
          data: {
            conversationId: conv.id,
            senderId: user.id,
            type: "SYSTEM",
            content: encryptChatContent(token),
          },
          include: CHAT_MESSAGE_INCLUDE,
        });
        await prisma.chatConversation.update({
          where: { id: conv.id },
          data: { lastMessageAt: now },
        });
        setCallLogMessageId(room.roomId, msgRow.id);
        emitChatEvent(memberIds, {
          kind: "message",
          message: serializeMessage(msgRow),
        } satisfies ChatStreamEvent);
      } catch {
        // don't fail the call join if history persistence fails
      }

      // Ring other members
      const others = memberIds.filter((id) => id !== user.id);
      if (others.length > 0) {
        emitChatEvent(others, {
          kind: "call-incoming",
          room,
          from: {
            id: user.id,
            name: user.name,
            avatarUrl: user.avatarUrl,
          },
          audioOnly: roomMode === "audio",
        } satisfies ChatStreamEvent);

        // Members without a live connection (app closed / backgrounded)
        // get a push so the call reaches them like a phone call.
        const online = new Set(getChatOnlineUserIds());
        const isGroup = conv.type === "GROUP";
        const pushTo = conv.members.filter((m) => m.userId !== user.id && !m.isMuted && !online.has(m.userId));
        void Promise.all(
          pushTo.map((m) =>
            sendWebPushToUser({
              userId: m.userId,
              id: `call-${room.roomId}`,
              title: isGroup ? `${conv.name ?? "Group"} call` : user.name,
              body: isGroup
                ? `${user.name} started a ${roomMode === "audio" ? "voice" : "video"} call`
                : `Incoming ${roomMode === "audio" ? "voice" : "video"} call`,
              link: `/chat?c=${conv.id}`,
              category: "call",
              data: {
                roomId: room.roomId,
                conversationId: conv.id,
                from: isGroup ? (conv.name ?? user.name) : user.name,
                fromId: user.id,
                avatar: user.avatarUrl ?? null,
                audioOnly: roomMode === "audio",
                sentAt: Date.now(),
              },
            }).catch(() => null)
          )
        );
      }
    } else if (logMessageId && (newlyAnswered || uniqueParticipantsCount >= 2)) {
      // Update live participant count on the call log card
      try {
        const token = encodeCallLogToken({
          roomId: room.roomId,
          mode: roomMode,
          status: "live",
          participantsCount: room.participants.length,
          title: room.title,
          meetingId: room.meetingId,
        });
        await prisma.chatMessage.update({
          where: { id: logMessageId },
          data: { content: encryptChatContent(token) },
        });
        await broadcastMessageUpdate(logMessageId);
      } catch {
        // ignore
      }
    }

    return NextResponse.json({
      data: {
        room,
        existingPeers,
        iceServers: getIceServers(),
      },
    });
  }

  if (input.action === "signal") {
    const room = getCallRoom(input.roomId);
    if (!room) {
      return NextResponse.json({ error: "Room not active" }, { status: 404 });
    }
    const sender = room.participants.get(input.fromPeerId);
    const target = room.participants.get(input.toPeerId);
    if (!sender || !target) {
      return NextResponse.json({ ok: true, dropped: true });
    }

    emitChatEvent([target.userId], {
      kind: "call-signal",
      roomId: input.roomId,
      fromPeerId: input.fromPeerId,
      toPeerId: input.toPeerId,
      signalType: input.signalType,
      payload: input.payload,
    } satisfies ChatStreamEvent);

    return NextResponse.json({ ok: true });
  }

  if (input.action === "media-state") {
    const updated = updateCallPeerMedia(input.roomId, input.peerId, {
      micOn: input.micOn,
      camOn: input.camOn,
      screenOn: input.screenOn,
      handRaised: input.handRaised,
    });
    if (!updated) {
      return NextResponse.json({ ok: true });
    }
    if (updated.otherUserIds.length > 0) {
      emitChatEvent(updated.otherUserIds, {
        kind: "call-peer-updated",
        roomId: input.roomId,
        peer: updated.peer,
      } satisfies ChatStreamEvent);
    }
    return NextResponse.json({ ok: true, data: updated.room });
  }

  if (input.action === "heartbeat") {
    const ok = touchCallPeer(input.roomId, input.peerId);
    return NextResponse.json({ ok });
  }

  // leave
  const left = leaveCallRoom(input.roomId, input.peerId);
  if (!left) {
    return NextResponse.json({ ok: true });
  }

  if (left.remainingUserIds.length > 0) {
    emitChatEvent(left.remainingUserIds, {
      kind: "call-peer-left",
      roomId: input.roomId,
      peerId: input.peerId,
    } satisfies ChatStreamEvent);
  }

  const members = await prisma.chatMember.findMany({
    where: { conversationId: left.conversationId },
    select: { userId: true },
  });
  emitChatEvent(
    members.map((m) => m.userId),
    {
      kind: "call-room-update",
      roomId: input.roomId,
      conversationId: left.conversationId,
      room: left.room,
    } satisfies ChatStreamEvent
  );

  // Finalize the persisted call history message (ended + duration, or missed)
  if (left.ended) {
    await finalizeCallLogMessage(left.ended);
  }

  return NextResponse.json({ ok: true });
}
