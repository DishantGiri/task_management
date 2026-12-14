import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getE2eeRestrictions } from "@/lib/meetings/capabilities";
import {
  emitMeetingEvent,
  getMeetingCaptureState,
  leaveLiveMeetingPeer,
  touchLiveMeetingPeer,
  updateLiveMeetingPeer,
} from "@/lib/meetings/realtime";
import {
  checkMeetingRateLimit,
  isMeetingHostOrCoHost,
  resolveMeetingActor,
} from "@/lib/meetings/security";
import {
  MEETING_PARTICIPANT_INCLUDE,
  serializeMeetingParticipant,
  serializeTranscriptSegment,
} from "@/lib/meetings/serializers";
import type { MeetingTranscriptSegmentDTO } from "@/lib/meetings/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const signalBodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("signal"),
    fromPeerId: z.string().min(4).max(120),
    toPeerId: z.string().min(4).max(120),
    signalType: z.enum(["offer", "answer", "ice"]),
    payload: z.unknown(),
  }),
  z.object({
    action: z.literal("media-state"),
    peerId: z.string().min(4).max(120),
    micOn: z.boolean().optional(),
    camOn: z.boolean().optional(),
    screenOn: z.boolean().optional(),
    speaking: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("heartbeat"),
    peerId: z.string().min(4).max(120),
  }),
  z.object({
    action: z.literal("leave"),
    peerId: z.string().min(4).max(120),
  }),
  z.object({
    action: z.literal("reaction"),
    emoji: z.string().min(1).max(16),
  }),
  z.object({
    action: z.literal("hand"),
    peerId: z.string().min(4).max(120),
    raised: z.boolean(),
  }),
  z.object({
    action: z.literal("caption"),
    text: z.string().trim().min(1).max(1000),
    language: z.string().min(2).max(16).default("en"),
    translatedText: z.string().max(1000).nullable().optional(),
    translatedLang: z.string().max(16).nullable().optional(),
    saveTranscript: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("annotation"),
    op: z.enum(["stroke", "clear"]),
    stroke: z
      .object({
        id: z.string(),
        color: z.string(),
        width: z.number().min(1).max(20),
        points: z.array(z.object({ x: z.number(), y: z.number() })).max(500),
      })
      .optional(),
  }),
  z.object({
    action: z.literal("slide-sync"),
    slideIndex: z.number().int().min(0).max(500),
  }),
]);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const guestHeader = request.headers.get("x-meeting-guest-token");

  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const actor = await resolveMeetingActor(meeting.id, guestHeader);
  const isHost = isMeetingHostOrCoHost(meeting, actor);

  if (actor.participant?.isBlocked) {
    return NextResponse.json({ error: "Blocked" }, { status: 403 });
  }
  if (!actor.participant || (!isHost && actor.participant.status !== "ADMITTED")) {
    return NextResponse.json(
      { error: "You must be admitted to this meeting first." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = signalBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const p = actor.participant;

  if (input.action === "signal") {
    emitMeetingEvent(meeting.id, {
      kind: "signal",
      meetingId: meeting.id,
      fromPeerId: input.fromPeerId,
      toPeerId: input.toPeerId,
      signalType: input.signalType,
      payload: input.payload,
    });
    return NextResponse.json({ ok: true });
  }

  if (input.action === "media-state") {
    // Server-side enforcement of media publishing controls!
    if (
      input.micOn === true &&
      !isHost &&
      (p.role === "VIEW_ONLY" || !meeting.allowMic || !p.canPublishAudio)
    ) {
      return NextResponse.json(
        { error: "Microphone publishing is disabled by the host." },
        { status: 403 }
      );
    }
    if (
      input.camOn === true &&
      !isHost &&
      (p.role === "VIEW_ONLY" || !meeting.allowCamera || !p.canPublishVideo)
    ) {
      return NextResponse.json(
        { error: "Camera publishing is disabled by the host." },
        { status: 403 }
      );
    }
    if (
      input.screenOn === true &&
      !isHost &&
      (p.role === "VIEW_ONLY" || !meeting.allowScreenShare || !p.canShareScreen)
    ) {
      return NextResponse.json(
        { error: "Screen sharing is disabled by the host." },
        { status: 403 }
      );
    }

    const updated = updateLiveMeetingPeer(meeting.id, input.peerId, {
      micOn: input.micOn,
      camOn: input.camOn,
      screenOn: input.screenOn,
      speaking: input.speaking,
    });
    if (updated) {
      emitMeetingEvent(meeting.id, {
        kind: "peer-updated",
        meetingId: meeting.id,
        peer: updated,
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (input.action === "heartbeat") {
    touchLiveMeetingPeer(meeting.id, input.peerId);
    await prisma.meetingParticipant
      .update({
        where: { id: p.id },
        data: { lastSeenAt: new Date() },
      })
      .catch(() => {});
    return NextResponse.json({ ok: true });
  }

  if (input.action === "leave") {
    const left = leaveLiveMeetingPeer(meeting.id, input.peerId);
    const now = new Date();
    const addSec = p.joinedAt
      ? Math.max(0, Math.round((now.getTime() - p.joinedAt.getTime()) / 1000))
      : 0;
    const updatedParticipant = await prisma.meetingParticipant.update({
      where: { id: p.id },
      data: {
        status: "LEFT",
        leftAt: now,
        totalDurationSec: p.totalDurationSec + addSec,
        handRaisedAt: null,
      },
      include: MEETING_PARTICIPANT_INCLUDE,
    });
    if (left) {
      emitMeetingEvent(meeting.id, {
        kind: "peer-left",
        meetingId: meeting.id,
        peerId: input.peerId,
        participantId: p.id,
      });
    }
    emitMeetingEvent(meeting.id, {
      kind: "participant-updated",
      meetingId: meeting.id,
      participant: serializeMeetingParticipant(updatedParticipant),
    });
    return NextResponse.json({ ok: true });
  }

  if (input.action === "reaction") {
    if (!isHost && (!meeting.allowReactions || p.role === "VIEW_ONLY")) {
      return NextResponse.json(
        { error: "Reactions are disabled in this meeting." },
        { status: 403 }
      );
    }
    const rl = checkMeetingRateLimit(`react:${meeting.id}:${p.id}`, 12, 10_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Slow down reactions." }, { status: 429 });
    }
    emitMeetingEvent(meeting.id, {
      kind: "reaction",
      meetingId: meeting.id,
      id: crypto.randomUUID(),
      emoji: input.emoji,
      senderName: p.displayName,
      participantId: p.id,
    });
    return NextResponse.json({ ok: true });
  }

  if (input.action === "hand") {
    const handRaisedAt = input.raised ? new Date() : null;
    const updatedParticipant = await prisma.meetingParticipant.update({
      where: { id: p.id },
      data: { handRaisedAt },
      include: MEETING_PARTICIPANT_INCLUDE,
    });
    const peer = updateLiveMeetingPeer(meeting.id, input.peerId, {
      handRaisedAt: handRaisedAt?.toISOString() ?? null,
    });
    if (peer) {
      emitMeetingEvent(meeting.id, {
        kind: "peer-updated",
        meetingId: meeting.id,
        peer,
      });
    }
    emitMeetingEvent(meeting.id, {
      kind: "participant-updated",
      meetingId: meeting.id,
      participant: serializeMeetingParticipant(updatedParticipant),
    });
    return NextResponse.json({ ok: true });
  }

  if (input.action === "caption") {
    const offsetSec = meeting.startedAt
      ? Math.max(
          0,
          Math.round((Date.now() - meeting.startedAt.getTime()) / 1000)
        )
      : 0;
    const capture = getMeetingCaptureState(meeting.id);
    const e2ee = getE2eeRestrictions(meeting.encryptionMode);
    const shouldSave =
      (input.saveTranscript || capture.transcribingActive) &&
      e2ee.canServerTranscribe;

    let dto: MeetingTranscriptSegmentDTO = {
      id: crypto.randomUUID(),
      meetingId: meeting.id,
      speakerName: p.displayName,
      speakerUserId: p.userId,
      language: input.language,
      text: input.text,
      translatedText: input.translatedText ?? null,
      translatedLang: input.translatedLang ?? null,
      offsetSec,
      createdAt: new Date().toISOString(),
    };

    if (shouldSave) {
      const row = await prisma.meetingTranscriptSegment.create({
        data: {
          meetingId: meeting.id,
          speakerName: p.displayName,
          speakerUserId: p.userId,
          language: input.language,
          text: input.text,
          translatedText: input.translatedText ?? null,
          translatedLang: input.translatedLang ?? null,
          offsetSec,
        },
      });
      dto = serializeTranscriptSegment(row);
    }

    emitMeetingEvent(meeting.id, {
      kind: "caption",
      meetingId: meeting.id,
      segment: dto,
      saved: shouldSave,
    });
    return NextResponse.json({ data: dto, saved: shouldSave });
  }

  if (input.action === "annotation") {
    if (!isHost && (!meeting.allowScreenShare || p.role === "VIEW_ONLY")) {
      return NextResponse.json(
        { error: "Annotations are disabled." },
        { status: 403 }
      );
    }
    emitMeetingEvent(meeting.id, {
      kind: "annotation",
      meetingId: meeting.id,
      action: input.op,
      stroke:
        input.op === "stroke" && input.stroke
          ? {
              ...input.stroke,
              authorName: p.displayName,
            }
          : undefined,
    });
    return NextResponse.json({ ok: true });
  }

  // slide-sync
  if (!isHost && !meeting.allowScreenShare) {
    return NextResponse.json({ error: "Presentation controls restricted." }, { status: 403 });
  }
  emitMeetingEvent(meeting.id, {
    kind: "slide-sync",
    meetingId: meeting.id,
    slideIndex: input.slideIndex,
    presenterName: p.displayName,
  });
  return NextResponse.json({ ok: true });
}
