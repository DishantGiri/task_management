import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { decryptChatContent } from "@/lib/chat/crypto";
import {
  getE2eeRestrictions,
  getMeetingCapabilities,
} from "@/lib/meetings/capabilities";
import {
  canActorAccessArtifacts,
  canUserSeeMeeting,
  isMeetingHostOrCoHost,
  recordMeetingAudit,
  resolveMeetingActor,
} from "@/lib/meetings/security";
import {
  MEETING_PARTICIPANT_INCLUDE,
  MEETING_SUMMARY_INCLUDE,
  serializeAiNote,
  serializeBreakoutRoom,
  serializeMeetingParticipant,
  serializeMeetingPoll,
  serializeMeetingQaItem,
  serializeMeetingRecording,
  serializeMeetingSummary,
  serializeTranscriptSegment,
} from "@/lib/meetings/serializers";
import {
  clearMeetingRuntime,
  emitMeetingEvent,
  getLiveMeetingPeers,
  getMeetingCaptureState,
} from "@/lib/meetings/realtime";
import { livekitStopEgress } from "@/lib/meetings/livekit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function findMeetingByIdOrCode(idOrCode: string) {
  return prisma.meeting.findFirst({
    where: {
      OR: [{ id: idOrCode }, { code: idOrCode.toLowerCase() }],
    },
    include: MEETING_SUMMARY_INCLUDE,
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const inviteToken = request.nextUrl.searchParams.get("invite") || undefined;
  const guestHeader = request.headers.get("x-meeting-guest-token");

  const meeting = await findMeetingByIdOrCode(id);
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const actor = await resolveMeetingActor(meeting.id, guestHeader);
  const isHost = isMeetingHostOrCoHost(meeting, actor);

  // Check if invite token is valid (not revoked, not expired, under maxUses)
  let validInvite: {
    id: string;
    role: string;
    email: string | null;
  } | null = null;
  if (inviteToken) {
    const inv = await prisma.meetingInvite.findFirst({
      where: {
        meetingId: meeting.id,
        token: inviteToken,
        revokedAt: null,
      },
    });
    if (
      inv &&
      (!inv.expiresAt || inv.expiresAt.getTime() > Date.now()) &&
      (inv.maxUses === null || inv.useCount < inv.maxUses)
    ) {
      validInvite = { id: inv.id, role: inv.role, email: inv.email };
    }
  }

  // Enforce access policy strictly on the server
  if (actor.participant?.isBlocked) {
    return NextResponse.json(
      { error: "You have been removed and blocked from this meeting." },
      { status: 403 }
    );
  }

  let canPreviewPreJoin = false;
  if (actor.user) {
    canPreviewPreJoin =
      (await canUserSeeMeeting(actor.user, meeting)) || Boolean(validInvite);
  } else {
    // Guest / anonymous: only allowed if GUEST_ALLOWED or holding a valid non-revoked invite
    canPreviewPreJoin =
      meeting.accessPolicy === "GUEST_ALLOWED" ||
      Boolean(validInvite) ||
      Boolean(actor.participant);
  }

  if (!canPreviewPreJoin) {
    return NextResponse.json(
      {
        error:
          meeting.accessPolicy === "WORKSPACE_ONLY"
            ? "Sign in with an authorized Taskquay workspace account to join this meeting."
            : "This meeting is invite-only. Request a valid invite link from the host.",
        code: "ACCESS_DENIED",
        requiresAuth: meeting.accessPolicy === "WORKSPACE_ONLY",
      },
      { status: actor.user ? 403 : 401 }
    );
  }

  const livePeers = getLiveMeetingPeers(meeting.id);
  const captureState = getMeetingCaptureState(meeting.id);
  const isAdmitted =
    isHost || actor.participant?.status === "ADMITTED";
  const canReadArtifacts = await canActorAccessArtifacts(meeting, actor);

  // Load detailed room state ONLY when admitted or authorized to read post-meeting artifacts
  const [
    participants,
    invites,
    breakoutRooms,
    polls,
    qaItems,
    chatMessages,
    recordings,
    transcriptSegments,
    aiNotes,
    auditEvents,
  ] = await Promise.all([
    isAdmitted || canReadArtifacts
      ? prisma.meetingParticipant.findMany({
          where: { meetingId: meeting.id },
          include: MEETING_PARTICIPANT_INCLUDE,
          orderBy: [{ role: "asc" }, { createdAt: "asc" }],
        })
      : Promise.resolve([]),
    isHost
      ? prisma.meetingInvite.findMany({
          where: { meetingId: meeting.id },
          orderBy: { createdAt: "desc" },
          take: 50,
        })
      : Promise.resolve([]),
    isAdmitted
      ? prisma.meetingBreakoutRoom.findMany({
          where: { meetingId: meeting.id },
          include: { participants: { select: { id: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
    isAdmitted || canReadArtifacts
      ? prisma.meetingPoll.findMany({
          where: { meetingId: meeting.id },
          include: { votes: true },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    isAdmitted || canReadArtifacts
      ? prisma.meetingQaItem.findMany({
          where: {
            meetingId: meeting.id,
            ...(isHost ? {} : { isHidden: false }),
          },
          include: { upvotes: true },
          orderBy: [{ isPinned: "desc" }, { upvoteCount: "desc" }, { createdAt: "desc" }],
        })
      : Promise.resolve([]),
    isAdmitted || (canReadArtifacts && (actor.user || meeting.allowGuestHistory))
      ? prisma.meetingChatMessage.findMany({
          where: {
            meetingId: meeting.id,
            ...(actor.kind === "guest" ? { visibleToGuests: true } : {}),
            ...(actor.participant?.breakoutRoomId
              ? {
                  OR: [
                    { breakoutRoomId: null },
                    { breakoutRoomId: actor.participant.breakoutRoomId },
                  ],
                }
              : { breakoutRoomId: null }),
          },
          orderBy: { createdAt: "asc" },
          take: 250,
        })
      : Promise.resolve([]),
    canReadArtifacts
      ? prisma.meetingRecording.findMany({
          where: { meetingId: meeting.id },
          orderBy: { startedAt: "desc" },
        })
      : Promise.resolve([]),
    canReadArtifacts
      ? prisma.meetingTranscriptSegment.findMany({
          where: { meetingId: meeting.id },
          orderBy: [{ offsetSec: "asc" }, { createdAt: "asc" }],
          take: 1000,
        })
      : Promise.resolve([]),
    canReadArtifacts
      ? prisma.meetingAiNote.findMany({
          where: { meetingId: meeting.id },
          orderBy: { createdAt: "desc" },
          take: 5,
        })
      : Promise.resolve([]),
    isHost
      ? prisma.meetingAuditEvent.findMany({
          where: { meetingId: meeting.id },
          orderBy: { createdAt: "desc" },
          take: 50,
        })
      : Promise.resolve([]),
  ]);

  const voterKey = actor.participant?.id ?? actor.actorKey;

  return NextResponse.json({
    data: {
      meeting: serializeMeetingSummary(meeting, livePeers.length),
      capabilities: getMeetingCapabilities(),
      e2eeRestrictions: getE2eeRestrictions(meeting.encryptionMode),
      captureState,
      actor: {
        kind: actor.kind,
        userId: actor.user?.id ?? null,
        displayName:
          actor.participant?.displayName ?? actor.user?.name ?? null,
        role: isHost
          ? actor.participant?.role ?? "HOST"
          : actor.participant?.role ?? (validInvite?.role || "GUEST"),
        status: actor.participant?.status ?? null,
        participantId: actor.participant?.id ?? null,
        isHost,
        canReadArtifacts,
        hasValidInvite: Boolean(validInvite),
        permissions: actor.participant
          ? {
              canPublishAudio:
                isHost || (meeting.allowMic && actor.participant.canPublishAudio && actor.participant.role !== "VIEW_ONLY"),
              canPublishVideo:
                isHost || (meeting.allowCamera && actor.participant.canPublishVideo && actor.participant.role !== "VIEW_ONLY"),
              canShareScreen:
                isHost || (meeting.allowScreenShare && actor.participant.canShareScreen && actor.participant.role !== "VIEW_ONLY"),
              canChat:
                isHost ||
                (meeting.allowChat &&
                  actor.participant.canChat &&
                  actor.participant.role !== "VIEW_ONLY" &&
                  (actor.kind !== "guest" || meeting.allowGuestChat)),
            }
          : null,
      },
      livePeers: isAdmitted ? livePeers : [],
      participants: participants.map(serializeMeetingParticipant),
      invites: invites.map((inv) => ({
        id: inv.id,
        token: inv.token,
        email: inv.email,
        userId: inv.userId,
        role: inv.role,
        maxUses: inv.maxUses,
        useCount: inv.useCount,
        expiresAt: inv.expiresAt?.toISOString() ?? null,
        revokedAt: inv.revokedAt?.toISOString() ?? null,
        createdAt: inv.createdAt.toISOString(),
      })),
      breakoutRooms: breakoutRooms.map(serializeBreakoutRoom),
      polls: polls.map((p) => serializeMeetingPoll(p, voterKey, isHost)),
      qaItems: qaItems.map((q) => serializeMeetingQaItem(q, voterKey)),
      chatMessages: chatMessages.map((m) => ({
        id: m.id,
        meetingId: m.meetingId,
        breakoutRoomId: m.breakoutRoomId,
        participantId: m.participantId,
        senderUserId: m.senderUserId,
        senderName: m.senderName,
        isGuest: m.isGuest,
        content: decryptChatContent(m.content),
        visibleToGuests: m.visibleToGuests,
        createdAt: m.createdAt.toISOString(),
      })),
      recordings: recordings.map((r) =>
        serializeMeetingRecording(r, actor.actorKey)
      ),
      transcriptSegments: transcriptSegments.map(serializeTranscriptSegment),
      aiNotes: aiNotes.map(serializeAiNote),
      auditEvents: auditEvents.map((e) => ({
        id: e.id,
        actorName: e.actorName,
        action: e.action,
        targetId: e.targetId,
        metadata: e.metadata,
        createdAt: e.createdAt.toISOString(),
      })),
    },
  });
}

const patchMeetingSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  startsAt: z.string().datetime().optional(),
  durationMin: z.number().int().min(5).max(480).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  recurrence: z
    .enum(["NONE", "DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY"])
    .optional(),
  accessPolicy: z
    .enum(["WORKSPACE_ONLY", "INVITED_ONLY", "GUEST_ALLOWED"])
    .optional(),
  waitingRoomEnabled: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  retentionDays: z.number().int().min(1).max(3650).optional(),
  allowChat: z.boolean().optional(),
  allowScreenShare: z.boolean().optional(),
  allowReactions: z.boolean().optional(),
  allowPolls: z.boolean().optional(),
  allowQa: z.boolean().optional(),
  allowMic: z.boolean().optional(),
  allowCamera: z.boolean().optional(),
  allowGuestChat: z.boolean().optional(),
  allowGuestHistory: z.boolean().optional(),
  autoRecord: z.boolean().optional(),
  autoTranscribe: z.boolean().optional(),
  allowAiNotes: z.boolean().optional(),
  spotlightPeerId: z.string().max(128).nullable().optional(),
  status: z.enum(["SCHEDULED", "LIVE", "ENDED", "CANCELLED"]).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const meeting = await findMeetingByIdOrCode(id);
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const actor = await resolveMeetingActor(meeting.id);
  if (!isMeetingHostOrCoHost(meeting, actor)) {
    return NextResponse.json({ error: "Host permission required" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = patchMeetingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const e2ee = getE2eeRestrictions(meeting.encryptionMode);
  const now = new Date();

  const updateData: Record<string, unknown> = {};
  if (input.title !== undefined) updateData.title = input.title;
  if (input.description !== undefined) updateData.description = input.description;
  if (input.startsAt !== undefined) {
    const d = new Date(input.startsAt);
    updateData.startsAt = d;
    const dur = input.durationMin ?? meeting.durationMin;
    updateData.endsAt = new Date(d.getTime() + dur * 60_000);
  }
  if (input.durationMin !== undefined) updateData.durationMin = input.durationMin;
  if (input.timezone !== undefined) updateData.timezone = input.timezone;
  if (input.recurrence !== undefined) updateData.recurrence = input.recurrence;
  if (input.accessPolicy !== undefined) updateData.accessPolicy = input.accessPolicy;
  if (input.waitingRoomEnabled !== undefined)
    updateData.waitingRoomEnabled = input.waitingRoomEnabled;
  if (input.isLocked !== undefined) updateData.isLocked = input.isLocked;
  if (input.retentionDays !== undefined)
    updateData.retentionDays = input.retentionDays;
  if (input.allowChat !== undefined) updateData.allowChat = input.allowChat;
  if (input.allowScreenShare !== undefined)
    updateData.allowScreenShare = input.allowScreenShare;
  if (input.allowReactions !== undefined)
    updateData.allowReactions = input.allowReactions;
  if (input.allowPolls !== undefined) updateData.allowPolls = input.allowPolls;
  if (input.allowQa !== undefined) updateData.allowQa = input.allowQa;
  if (input.allowMic !== undefined) updateData.allowMic = input.allowMic;
  if (input.allowCamera !== undefined) updateData.allowCamera = input.allowCamera;
  if (input.allowGuestChat !== undefined)
    updateData.allowGuestChat = input.allowGuestChat;
  if (input.allowGuestHistory !== undefined)
    updateData.allowGuestHistory = input.allowGuestHistory;
  if (input.autoRecord !== undefined)
    updateData.autoRecord = e2ee.canServerRecord ? input.autoRecord : false;
  if (input.autoTranscribe !== undefined)
    updateData.autoTranscribe = e2ee.canServerTranscribe
      ? input.autoTranscribe
      : false;
  if (input.allowAiNotes !== undefined)
    updateData.allowAiNotes = e2ee.canUseAiNotes ? input.allowAiNotes : false;
  if (input.spotlightPeerId !== undefined)
    updateData.spotlightPeerId = input.spotlightPeerId;

  if (input.status === "CANCELLED") {
    updateData.status = "CANCELLED";
    updateData.cancelledAt = now;
  } else if (input.status === "ENDED") {
    updateData.status = "ENDED";
    updateData.endedAt = now;
    if (meeting.broadcastEgressId) {
      void livekitStopEgress(meeting.broadcastEgressId);
      updateData.broadcastStatus = "STOPPED";
    }
  } else if (input.status === "LIVE") {
    updateData.status = "LIVE";
    if (!meeting.startedAt) updateData.startedAt = now;
  } else if (input.status === "SCHEDULED") {
    updateData.status = "SCHEDULED";
    updateData.cancelledAt = null;
  }

  const updated = await prisma.meeting.update({
    where: { id: meeting.id },
    data: updateData,
    include: MEETING_SUMMARY_INCLUDE,
  });

  if (input.status === "ENDED") {
    // Mark all currently admitted participants as LEFT and accumulate attendance duration
    const activeParticipants = await prisma.meetingParticipant.findMany({
      where: { meetingId: meeting.id, status: "ADMITTED" },
    });
    for (const p of activeParticipants) {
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
    emitMeetingEvent(meeting.id, {
      kind: "meeting-ended",
      meetingId: meeting.id,
      endedBy: actor.user?.name ?? "Host",
    });
    clearMeetingRuntime(meeting.id);
  } else {
    const livePeers = getLiveMeetingPeers(meeting.id);
    emitMeetingEvent(meeting.id, {
      kind: "meeting-updated",
      meetingId: meeting.id,
      patch: serializeMeetingSummary(updated, livePeers.length),
    });
  }

  await recordMeetingAudit({
    meetingId: meeting.id,
    actorUserId: actor.user?.id,
    actorName: actor.user?.name ?? "Host",
    action: input.status ? `meeting.status_${input.status.toLowerCase()}` : "meeting.updated",
    metadata: updateData,
  });

  return NextResponse.json({
    data: serializeMeetingSummary(updated, getLiveMeetingPeers(meeting.id).length),
  });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const meeting = await findMeetingByIdOrCode(id);
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  const actor = await resolveMeetingActor(meeting.id);
  if (!isMeetingHostOrCoHost(meeting, actor)) {
    return NextResponse.json({ error: "Host permission required" }, { status: 403 });
  }

  await prisma.meeting.update({
    where: { id: meeting.id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  emitMeetingEvent(meeting.id, {
    kind: "meeting-ended",
    meetingId: meeting.id,
    endedBy: actor.user?.name ?? "Host",
  });
  clearMeetingRuntime(meeting.id);

  await recordMeetingAudit({
    meetingId: meeting.id,
    actorUserId: actor.user?.id,
    actorName: actor.user?.name ?? "Host",
    action: "meeting.cancelled",
  });

  return NextResponse.json({ ok: true });
}
