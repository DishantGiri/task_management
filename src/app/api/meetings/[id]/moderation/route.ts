import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  livekitRemoveParticipant,
  livekitStopEgress,
  livekitUpdateParticipantPermissions,
} from "@/lib/meetings/livekit";
import {
  clearMeetingRuntime,
  emitMeetingEvent,
  getLiveMeetingPeers,
  removeParticipantPeers,
  updateLivePeersByParticipant,
} from "@/lib/meetings/realtime";
import {
  isMeetingHostOrCoHost,
  recordMeetingAudit,
  resolveMeetingActor,
} from "@/lib/meetings/security";
import {
  MEETING_PARTICIPANT_INCLUDE,
  serializeMeetingParticipant,
} from "@/lib/meetings/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const moderationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("admit"),
    participantId: z.string().min(1),
  }),
  z.object({
    action: z.literal("deny"),
    participantId: z.string().min(1),
    block: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("remove"),
    participantId: z.string().min(1),
    block: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("set-role"),
    participantId: z.string().min(1),
    role: z.enum(["CO_HOST", "PARTICIPANT", "VIEW_ONLY"]),
  }),
  z.object({
    action: z.literal("mute"),
    participantId: z.string().min(1),
    media: z.enum(["audio", "video", "screen"]).default("audio"),
  }),
  z.object({
    action: z.literal("mute-all"),
    media: z.enum(["audio", "video"]).default("audio"),
  }),
  z.object({
    action: z.literal("set-permissions"),
    participantId: z.string().min(1),
    canPublishAudio: z.boolean().optional(),
    canPublishVideo: z.boolean().optional(),
    canShareScreen: z.boolean().optional(),
    canChat: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("lower-hand"),
    participantId: z.string().min(1),
  }),
  z.object({
    action: z.literal("spotlight"),
    peerId: z.string().nullable(),
  }),
  z.object({
    action: z.literal("end-for-all"),
  }),
]);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const actor = await resolveMeetingActor(meeting.id);
  if (!actor.user || !isMeetingHostOrCoHost(meeting, actor)) {
    return NextResponse.json(
      { error: "Only hosts and co-hosts can perform moderation actions." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = moderationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid moderation action", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const roomName = meeting.livekitRoomName || `tq-${meeting.code}`;

  if (input.action === "admit") {
    const updated = await prisma.meetingParticipant.update({
      where: { id: input.participantId },
      data: { status: "ADMITTED", joinedAt: new Date(), isBlocked: false },
      include: MEETING_PARTICIPANT_INCLUDE,
    });
    const dto = serializeMeetingParticipant(updated);
    emitMeetingEvent(meeting.id, {
      kind: "participant-updated",
      meetingId: meeting.id,
      participant: dto,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "moderation.admit",
      targetId: updated.id,
    });
    return NextResponse.json({ data: dto });
  }

  if (input.action === "deny") {
    const updated = await prisma.meetingParticipant.update({
      where: { id: input.participantId },
      data: { status: "DENIED", isBlocked: input.block },
      include: MEETING_PARTICIPANT_INCLUDE,
    });
    emitMeetingEvent(meeting.id, {
      kind: "participant-removed",
      meetingId: meeting.id,
      participantId: updated.id,
      blocked: input.block,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "moderation.deny",
      targetId: updated.id,
      metadata: { blocked: input.block },
    });
    return NextResponse.json({ ok: true });
  }

  if (input.action === "remove") {
    const target = await prisma.meetingParticipant.findFirst({
      where: { id: input.participantId, meetingId: meeting.id },
    });
    if (!target) {
      return NextResponse.json({ error: "Participant not found" }, { status: 404 });
    }
    if (target.userId === meeting.hostId) {
      return NextResponse.json(
        { error: "Cannot remove the meeting host." },
        { status: 400 }
      );
    }
    const now = new Date();
    const addSec = target.joinedAt
      ? Math.max(0, Math.round((now.getTime() - target.joinedAt.getTime()) / 1000))
      : 0;
    await prisma.meetingParticipant.update({
      where: { id: target.id },
      data: {
        status: "REMOVED",
        isBlocked: input.block,
        leftAt: now,
        totalDurationSec: target.totalDurationSec + addSec,
      },
    });
    const removedPeerIds = removeParticipantPeers(meeting.id, target.id);
    for (const peerId of removedPeerIds) {
      void livekitRemoveParticipant(roomName, peerId);
      emitMeetingEvent(meeting.id, {
        kind: "peer-left",
        meetingId: meeting.id,
        peerId,
        participantId: target.id,
      });
    }
    emitMeetingEvent(meeting.id, {
      kind: "participant-removed",
      meetingId: meeting.id,
      participantId: target.id,
      blocked: input.block,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "moderation.remove",
      targetId: target.id,
      metadata: { blocked: input.block },
    });
    return NextResponse.json({ ok: true });
  }

  if (input.action === "set-role") {
    const isViewOnly = input.role === "VIEW_ONLY";
    const updated = await prisma.meetingParticipant.update({
      where: { id: input.participantId },
      data: {
        role: input.role,
        ...(isViewOnly
          ? {
              canPublishAudio: false,
              canPublishVideo: false,
              canShareScreen: false,
              canChat: false,
            }
          : {
              canPublishAudio: meeting.allowMic,
              canPublishVideo: meeting.allowCamera,
              canShareScreen: meeting.allowScreenShare,
              canChat: meeting.allowChat,
            }),
      },
      include: MEETING_PARTICIPANT_INCLUDE,
    });
    const peers = updateLivePeersByParticipant(meeting.id, updated.id, {
      role: input.role,
      ...(isViewOnly ? { micOn: false, camOn: false, screenOn: false } : {}),
    });
    for (const peer of peers) {
      emitMeetingEvent(meeting.id, {
        kind: "peer-updated",
        meetingId: meeting.id,
        peer,
      });
      void livekitUpdateParticipantPermissions({
        roomName,
        identity: peer.peerId,
        canPublish: !isViewOnly,
        canPublishData: !isViewOnly && updated.canChat,
        canPublishSources: isViewOnly
          ? []
          : ["camera", "microphone", "screen_share", "screen_share_audio"],
      });
    }
    if (isViewOnly) {
      emitMeetingEvent(meeting.id, {
        kind: "force-mute",
        meetingId: meeting.id,
        targetParticipantId: updated.id,
        media: "audio",
        byName: actor.user.name,
      });
      emitMeetingEvent(meeting.id, {
        kind: "force-mute",
        meetingId: meeting.id,
        targetParticipantId: updated.id,
        media: "video",
        byName: actor.user.name,
      });
    }
    const dto = serializeMeetingParticipant(updated);
    emitMeetingEvent(meeting.id, {
      kind: "participant-updated",
      meetingId: meeting.id,
      participant: dto,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "moderation.set_role",
      targetId: updated.id,
      metadata: { role: input.role },
    });
    return NextResponse.json({ data: dto });
  }

  if (input.action === "mute") {
    emitMeetingEvent(meeting.id, {
      kind: "force-mute",
      meetingId: meeting.id,
      targetParticipantId: input.participantId,
      media: input.media,
      byName: actor.user.name,
    });
    const patch =
      input.media === "audio"
        ? { micOn: false }
        : input.media === "video"
        ? { camOn: false }
        : { screenOn: false };
    const peers = updateLivePeersByParticipant(
      meeting.id,
      input.participantId,
      patch
    );
    for (const peer of peers) {
      emitMeetingEvent(meeting.id, {
        kind: "peer-updated",
        meetingId: meeting.id,
        peer,
      });
    }
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: `moderation.mute_${input.media}`,
      targetId: input.participantId,
    });
    return NextResponse.json({ ok: true });
  }

  if (input.action === "mute-all") {
    emitMeetingEvent(meeting.id, {
      kind: "force-mute",
      meetingId: meeting.id,
      targetParticipantId: "all",
      media: input.media,
      byName: actor.user.name,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: `moderation.mute_all_${input.media}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (input.action === "set-permissions") {
    const updated = await prisma.meetingParticipant.update({
      where: { id: input.participantId },
      data: {
        ...(input.canPublishAudio !== undefined
          ? { canPublishAudio: input.canPublishAudio }
          : {}),
        ...(input.canPublishVideo !== undefined
          ? { canPublishVideo: input.canPublishVideo }
          : {}),
        ...(input.canShareScreen !== undefined
          ? { canShareScreen: input.canShareScreen }
          : {}),
        ...(input.canChat !== undefined ? { canChat: input.canChat } : {}),
      },
      include: MEETING_PARTICIPANT_INCLUDE,
    });
    const dto = serializeMeetingParticipant(updated);
    emitMeetingEvent(meeting.id, {
      kind: "participant-updated",
      meetingId: meeting.id,
      participant: dto,
    });
    if (input.canPublishAudio === false) {
      emitMeetingEvent(meeting.id, {
        kind: "force-mute",
        meetingId: meeting.id,
        targetParticipantId: updated.id,
        media: "audio",
        byName: actor.user.name,
      });
    }
    if (input.canPublishVideo === false) {
      emitMeetingEvent(meeting.id, {
        kind: "force-mute",
        meetingId: meeting.id,
        targetParticipantId: updated.id,
        media: "video",
        byName: actor.user.name,
      });
    }
    if (input.canShareScreen === false) {
      emitMeetingEvent(meeting.id, {
        kind: "force-mute",
        meetingId: meeting.id,
        targetParticipantId: updated.id,
        media: "screen",
        byName: actor.user.name,
      });
    }
    return NextResponse.json({ data: dto });
  }

  if (input.action === "lower-hand") {
    const updated = await prisma.meetingParticipant.update({
      where: { id: input.participantId },
      data: { handRaisedAt: null },
      include: MEETING_PARTICIPANT_INCLUDE,
    });
    const peers = updateLivePeersByParticipant(meeting.id, updated.id, {
      handRaisedAt: null,
    });
    for (const peer of peers) {
      emitMeetingEvent(meeting.id, {
        kind: "peer-updated",
        meetingId: meeting.id,
        peer,
      });
    }
    emitMeetingEvent(meeting.id, {
      kind: "participant-updated",
      meetingId: meeting.id,
      participant: serializeMeetingParticipant(updated),
    });
    return NextResponse.json({ ok: true });
  }

  if (input.action === "spotlight") {
    await prisma.meeting.update({
      where: { id: meeting.id },
      data: { spotlightPeerId: input.peerId },
    });
    emitMeetingEvent(meeting.id, {
      kind: "meeting-updated",
      meetingId: meeting.id,
      patch: { spotlightPeerId: input.peerId },
    });
    return NextResponse.json({ ok: true });
  }

  // end-for-all
  const now = new Date();
  if (meeting.broadcastEgressId) {
    void livekitStopEgress(meeting.broadcastEgressId);
  }
  await prisma.meeting.update({
    where: { id: meeting.id },
    data: {
      status: "ENDED",
      endedAt: now,
      broadcastStatus: meeting.broadcastEgressId ? "STOPPED" : meeting.broadcastStatus,
    },
  });
  const active = await prisma.meetingParticipant.findMany({
    where: { meetingId: meeting.id, status: "ADMITTED" },
  });
  for (const p of active) {
    const addSec = p.joinedAt
      ? Math.max(0, Math.round((now.getTime() - p.joinedAt.getTime()) / 1000))
      : 0;
    await prisma.meetingParticipant.update({
      where: { id: p.id },
      data: {
        status: "LEFT",
        leftAt: now,
        totalDurationSec: p.totalDurationSec + addSec,
        handRaisedAt: null,
        breakoutRoomId: null,
      },
    });
  }
  for (const peer of getLiveMeetingPeers(meeting.id)) {
    void livekitRemoveParticipant(roomName, peer.peerId);
  }
  emitMeetingEvent(meeting.id, {
    kind: "meeting-ended",
    meetingId: meeting.id,
    endedBy: actor.user.name,
  });
  clearMeetingRuntime(meeting.id);

  await recordMeetingAudit({
    meetingId: meeting.id,
    actorUserId: actor.user.id,
    actorName: actor.user.name,
    action: "moderation.end_for_all",
  });

  return NextResponse.json({ ok: true });
}
