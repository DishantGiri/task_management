import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { MeetingParticipantRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getIceServers } from "@/lib/chat/calls";
import { getMeetingCapabilities } from "@/lib/meetings/capabilities";
import { issueLiveKitRoomToken } from "@/lib/meetings/livekit";
import {
  emitMeetingEvent,
  getMeetingCaptureState,
  joinLiveMeetingPeer,
  setMeetingCaptureState,
} from "@/lib/meetings/realtime";
import {
  GUEST_COOKIE_NAME,
  canUserSeeMeeting,
  checkMeetingRateLimit,
  generateGuestSecret,
  hashToken,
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

const joinSchema = z.object({
  peerId: z.string().min(4).max(120),
  displayName: z.string().trim().min(1).max(100).optional(),
  inviteToken: z.string().max(128).optional(),
  isCompanion: z.boolean().default(false),
  handoff: z.boolean().default(false),
  micOn: z.boolean().default(true),
  camOn: z.boolean().default(true),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

  const rl = checkMeetingRateLimit(`join:${id}:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many join requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  if (meeting.status === "CANCELLED" || meeting.cancelledAt) {
    return NextResponse.json(
      { error: "This meeting has been cancelled." },
      { status: 410 }
    );
  }
  if (meeting.status === "ENDED") {
    return NextResponse.json(
      { error: "This meeting has already ended." },
      { status: 410 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = joinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid join request", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const guestHeader = request.headers.get("x-meeting-guest-token");
  const actor = await resolveMeetingActor(meeting.id, guestHeader);
  const isHost = isMeetingHostOrCoHost(meeting, actor);

  if (actor.participant?.isBlocked) {
    return NextResponse.json(
      { error: "You are blocked from rejoining this meeting." },
      { status: 403 }
    );
  }

  // Validate invite token if supplied
  let validInvite: {
    id: string;
    role: MeetingParticipantRole;
    email: string | null;
    maxUses: number | null;
    useCount: number;
  } | null = null;

  if (input.inviteToken) {
    const inv = await prisma.meetingInvite.findFirst({
      where: {
        meetingId: meeting.id,
        token: input.inviteToken,
      },
    });
    if (!inv || inv.revokedAt) {
      return NextResponse.json(
        { error: "This invite link has been revoked." },
        { status: 403 }
      );
    }
    if (inv.expiresAt && inv.expiresAt.getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "This invite link has expired." },
        { status: 403 }
      );
    }
    if (inv.maxUses !== null && inv.useCount >= inv.maxUses) {
      return NextResponse.json(
        { error: "This invite link has reached its maximum uses." },
        { status: 403 }
      );
    }
    validInvite = {
      id: inv.id,
      role: inv.role,
      email: inv.email,
      maxUses: inv.maxUses,
      useCount: inv.useCount,
    };
  }

  // Enforce meeting lock (hosts/co-hosts & already-admitted reconnecting participants can still enter)
  if (
    meeting.isLocked &&
    !isHost &&
    actor.participant?.status !== "ADMITTED"
  ) {
    return NextResponse.json(
      { error: "This meeting is locked by the host." },
      { status: 403 }
    );
  }

  // Enforce access policy strictly on server
  if (actor.user) {
    const allowedWorkspace =
      (await canUserSeeMeeting(actor.user, meeting)) || Boolean(validInvite);
    if (!allowedWorkspace) {
      return NextResponse.json(
        { error: "You are not invited or authorized to join this meeting." },
        { status: 403 }
      );
    }
  } else {
    // External guest
    if (meeting.accessPolicy === "WORKSPACE_ONLY") {
      return NextResponse.json(
        { error: "Only signed-in Taskquay workspace members can join this meeting." },
        { status: 401 }
      );
    }
    if (
      meeting.accessPolicy === "INVITED_ONLY" &&
      !validInvite &&
      !actor.participant
    ) {
      return NextResponse.json(
        { error: "A valid invitation link is required to join this meeting." },
        { status: 403 }
      );
    }
    if (!actor.participant && !input.displayName) {
      return NextResponse.json(
        { error: "Please enter a display name to join as a guest." },
        { status: 400 }
      );
    }
  }

  let newGuestSecret: string | null = null;
  let participant = actor.participant;
  const now = new Date();

  if (!participant) {
    let guestTokenHash: string | null = actor.guestTokenHash;
    if (!actor.user && !guestTokenHash) {
      newGuestSecret = generateGuestSecret();
      guestTokenHash = hashToken(newGuestSecret);
    }

    const assignedRole: MeetingParticipantRole = isHost
      ? "HOST"
      : validInvite?.role ?? (actor.user ? "PARTICIPANT" : "GUEST");

    // Determine whether this participant must wait in the waiting room
    const mustWait =
      !isHost &&
      meeting.waitingRoomEnabled &&
      (assignedRole === "GUEST" ||
        meeting.accessPolicy === "INVITED_ONLY" ||
        !actor.user);

    participant = await prisma.meetingParticipant.create({
      data: {
        meetingId: meeting.id,
        userId: actor.user?.id ?? null,
        guestTokenHash,
        displayName:
          input.displayName || actor.user?.name || "Guest",
        email: actor.user?.email ?? validInvite?.email ?? null,
        role: assignedRole,
        status: mustWait ? "WAITING" : "ADMITTED",
        isCompanion: input.isCompanion,
        canPublishAudio: assignedRole !== "VIEW_ONLY" && meeting.allowMic,
        canPublishVideo: assignedRole !== "VIEW_ONLY" && meeting.allowCamera,
        canShareScreen:
          assignedRole !== "VIEW_ONLY" && meeting.allowScreenShare,
        canChat:
          assignedRole !== "VIEW_ONLY" &&
          meeting.allowChat &&
          (assignedRole !== "GUEST" || meeting.allowGuestChat),
        joinedAt: mustWait ? null : now,
        lastSeenAt: now,
      },
    });

    if (validInvite) {
      await prisma.meetingInvite.update({
        where: { id: validInvite.id },
        data: { useCount: { increment: 1 } },
      });
    }
  } else {
    if (participant.status === "DENIED") {
      return NextResponse.json(
        { error: "The host declined your request to join this meeting." },
        { status: 403 }
      );
    }
    if (participant.status === "REMOVED" && participant.isBlocked) {
      return NextResponse.json(
        { error: "You were removed from this meeting." },
        { status: 403 }
      );
    }

    const shouldReAdmit =
      isHost ||
      participant.status === "ADMITTED" ||
      (participant.status === "LEFT" && !meeting.waitingRoomEnabled);

    const nextStatus =
      participant.status === "WAITING"
        ? "WAITING"
        : shouldReAdmit
        ? "ADMITTED"
        : "WAITING";

    participant = await prisma.meetingParticipant.update({
      where: { id: participant.id },
      data: {
        displayName: input.displayName || participant.displayName,
        status: nextStatus,
        isCompanion: input.isCompanion,
        joinedAt:
          nextStatus === "ADMITTED"
            ? participant.joinedAt ?? now
            : participant.joinedAt,
        lastSeenAt: now,
      },
    });
  }

  const fullParticipant = await prisma.meetingParticipant.findUniqueOrThrow({
    where: { id: participant.id },
    include: MEETING_PARTICIPANT_INCLUDE,
  });
  const participantDTO = serializeMeetingParticipant(fullParticipant);

  const attachGuestCookie = (res: NextResponse) => {
    if (newGuestSecret) {
      res.cookies.set(GUEST_COOKIE_NAME, newGuestSecret, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24,
      });
    }
    return res;
  };

  // Waiting room: do NOT issue any LiveKit/WebRTC media token until admitted!
  if (participant.status === "WAITING") {
    emitMeetingEvent(meeting.id, {
      kind: "participant-waiting",
      meetingId: meeting.id,
      participant: participantDTO,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user?.id,
      actorName: participant.displayName,
      action: "participant.waiting",
      targetId: participant.id,
    });
    return attachGuestCookie(
      NextResponse.json({
        data: {
          status: "WAITING",
          participant: participantDTO,
          guestToken: newGuestSecret,
        },
      })
    );
  }

  // Transition SCHEDULED -> LIVE on first admitted join
  if (meeting.status === "SCHEDULED") {
    await prisma.meeting.update({
      where: { id: meeting.id },
      data: { status: "LIVE", startedAt: meeting.startedAt ?? now },
    });
    if (meeting.autoTranscribe && meeting.encryptionMode !== "E2EE") {
      setMeetingCaptureState(meeting.id, { transcribingActive: true });
    }
  }

  // Enforce server-side effective media permissions
  const effectiveAudio =
    !input.isCompanion &&
    participant.role !== "VIEW_ONLY" &&
    (isHost || (meeting.allowMic && participant.canPublishAudio));
  const effectiveVideo =
    !input.isCompanion &&
    participant.role !== "VIEW_ONLY" &&
    (isHost || (meeting.allowCamera && participant.canPublishVideo));
  const effectiveScreen =
    participant.role !== "VIEW_ONLY" &&
    (isHost || (meeting.allowScreenShare && participant.canShareScreen));
  const effectiveChat =
    participant.role !== "VIEW_ONLY" &&
    (isHost ||
      (meeting.allowChat &&
        participant.canChat &&
        (participant.role !== "GUEST" || meeting.allowGuestChat)));

  const { joinedPeer, existingPeers, evictedPeerIds } = joinLiveMeetingPeer(
    meeting.id,
    {
      peerId: input.peerId,
      participantId: participant.id,
      userId: participant.userId,
      displayName: participant.displayName,
      avatarUrl: fullParticipant.user?.avatarUrl ?? null,
      role: participant.role,
      isCompanion: input.isCompanion,
      breakoutRoomId: participant.breakoutRoomId,
      micOn: effectiveAudio ? input.micOn : false,
      camOn: effectiveVideo ? input.camOn : false,
      screenOn: false,
      speaking: false,
      handRaisedAt: participant.handRaisedAt?.toISOString() ?? null,
    },
    { handoff: input.handoff }
  );

  for (const oldPeerId of evictedPeerIds) {
    emitMeetingEvent(meeting.id, {
      kind: "peer-left",
      meetingId: meeting.id,
      peerId: oldPeerId,
      participantId: participant.id,
    });
  }

  emitMeetingEvent(meeting.id, {
    kind: "peer-joined",
    meetingId: meeting.id,
    peer: joinedPeer,
  });

  emitMeetingEvent(meeting.id, {
    kind: "participant-updated",
    meetingId: meeting.id,
    participant: participantDTO,
  });

  const caps = getMeetingCapabilities();
  const roomName =
    participant.breakoutRoomId
      ? `${meeting.livekitRoomName || `tq-${meeting.code}`}:bo:${participant.breakoutRoomId}`
      : meeting.livekitRoomName || `tq-${meeting.code}`;

  const livekit = issueLiveKitRoomToken({
    roomName,
    identity: input.peerId,
    name: participant.displayName,
    role: participant.role,
    canPublishAudio: effectiveAudio,
    canPublishVideo: effectiveVideo,
    canShareScreen: effectiveScreen,
    canChat: effectiveChat,
    isCompanion: input.isCompanion,
  });

  await recordMeetingAudit({
    meetingId: meeting.id,
    actorUserId: actor.user?.id,
    actorName: participant.displayName,
    action: input.handoff
      ? "participant.handoff"
      : input.isCompanion
      ? "participant.joined_companion"
      : "participant.joined",
    targetId: participant.id,
  });

  return attachGuestCookie(
    NextResponse.json({
      data: {
        status: "ADMITTED",
        participant: participantDTO,
        peer: joinedPeer,
        existingPeers,
        iceServers: getIceServers(),
        transport: livekit ? "livekit" : caps.mediaTransport,
        livekit,
        captureState: getMeetingCaptureState(meeting.id),
        permissions: {
          canPublishAudio: effectiveAudio,
          canPublishVideo: effectiveVideo,
          canShareScreen: effectiveScreen,
          canChat: effectiveChat,
        },
        guestToken: newGuestSecret,
      },
    })
  );
}
