import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getE2eeRestrictions,
  getMeetingCapabilities,
} from "@/lib/meetings/capabilities";
import {
  livekitStartRoomRecording,
  livekitStopEgress,
} from "@/lib/meetings/livekit";
import {
  emitMeetingEvent,
  getMeetingCaptureState,
  setMeetingCaptureState,
} from "@/lib/meetings/realtime";
import {
  canActorAccessArtifacts,
  isMeetingHostOrCoHost,
  recordMeetingAudit,
  resolveMeetingActor,
} from "@/lib/meetings/security";
import { serializeMeetingRecording } from "@/lib/meetings/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RECORDINGS_DIR = path.join(process.cwd(), "uploads", "meetings");
const MAX_UPLOAD_BYTES = 250 * 1024 * 1024; // 250MB cap for authorized local captures

export async function GET(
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
  if (!(await canActorAccessArtifacts(meeting, actor))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const recordings = await prisma.meetingRecording.findMany({
    where: { meetingId: meeting.id },
    orderBy: { startedAt: "desc" },
  });

  return NextResponse.json({
    data: recordings.map((r) => serializeMeetingRecording(r, actor.actorKey)),
    captureState: getMeetingCaptureState(meeting.id),
  });
}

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
      { error: "Only hosts and co-hosts can manage recording and transcription." },
      { status: 403 }
    );
  }

  const e2ee = getE2eeRestrictions(meeting.encryptionMode);
  const contentType = request.headers.get("content-type") || "";

  // Multipart upload: saving an authorized local MediaRecorder capture
  if (contentType.includes("multipart/form-data")) {
    if (!e2ee.canServerRecord) {
      return NextResponse.json({ error: e2ee.reason }, { status: 403 });
    }
    const form = await request.formData();
    const file = form.get("file");
    const recordingId = String(form.get("recordingId") || "").trim() || null;
    const durationSec = Number(form.get("durationSec") || 0) || null;

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Recording file is required" },
        { status: 400 }
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Recording exceeds 250 MB upload limit" },
        { status: 413 }
      );
    }

    await fs.mkdir(RECORDINGS_DIR, { recursive: true });
    const ext = file.type.includes("mp4") ? "mp4" : "webm";
    const storageName = `${meeting.id}-${crypto.randomUUID()}.${ext}`;
    const fullPath = path.join(RECORDINGS_DIR, storageName);
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(fullPath, buffer);

    const expiresAt = new Date(
      Date.now() + meeting.retentionDays * 24 * 3600_000
    );

    const record = recordingId
      ? await prisma.meetingRecording.update({
          where: { id: recordingId },
          data: {
            status: "READY",
            storagePath: storageName,
            mimeType: file.type || "video/webm",
            fileSize: buffer.length,
            durationSec,
            completedAt: new Date(),
            expiresAt,
          },
        })
      : await prisma.meetingRecording.create({
          data: {
            meetingId: meeting.id,
            provider: "local",
            status: "READY",
            storagePath: storageName,
            mimeType: file.type || "video/webm",
            fileSize: buffer.length,
            durationSec,
            startedById: actor.user.id,
            completedAt: new Date(),
            expiresAt,
          },
        });

    const nextCapture = setMeetingCaptureState(meeting.id, {
      recordingActive: false,
      recordingId: null,
    });
    emitMeetingEvent(meeting.id, {
      kind: "capture-status",
      meetingId: meeting.id,
      recordingActive: nextCapture.recordingActive,
      transcribingActive: nextCapture.transcribingActive,
      recordingId: record.id,
      actorName: actor.user.name,
    });

    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "recording.ready",
      targetId: record.id,
      metadata: { fileSize: buffer.length, durationSec },
    });

    return NextResponse.json({
      data: serializeMeetingRecording(record, actor.actorKey),
    });
  }

  let body: { action?: string; recordingId?: string; enabled?: boolean };
  try {
    body = (await request.json()) as {
      action?: string;
      recordingId?: string;
      enabled?: boolean;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.action === "toggle-transcription") {
    const enable = Boolean(body.enabled);
    if (enable && !e2ee.canServerTranscribe) {
      return NextResponse.json({ error: e2ee.reason }, { status: 403 });
    }
    const nextCapture = setMeetingCaptureState(meeting.id, {
      transcribingActive: enable,
    });
    emitMeetingEvent(meeting.id, {
      kind: "capture-status",
      meetingId: meeting.id,
      recordingActive: nextCapture.recordingActive,
      transcribingActive: nextCapture.transcribingActive,
      recordingId: nextCapture.recordingId,
      actorName: actor.user.name,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: enable ? "transcription.started" : "transcription.stopped",
    });
    return NextResponse.json({ captureState: nextCapture });
  }

  if (body.action === "start") {
    if (!e2ee.canServerRecord) {
      return NextResponse.json({ error: e2ee.reason }, { status: 403 });
    }
    const caps = getMeetingCapabilities();
    const expiresAt = new Date(
      Date.now() + meeting.retentionDays * 24 * 3600_000
    );

    if (caps.cloudRecordingConfigured) {
      const roomName = meeting.livekitRoomName || `tq-${meeting.code}`;
      const filepath = `meetings/${meeting.id}/${Date.now()}.mp4`;
      const egressRes = await livekitStartRoomRecording({ roomName, filepath });
      if (!egressRes.ok || !egressRes.data?.egress_id) {
        return NextResponse.json(
          {
            error:
              egressRes.error ||
              "Cloud recording egress failed to start. Check LiveKit Egress configuration.",
          },
          { status: 502 }
        );
      }

      const rec = await prisma.meetingRecording.create({
        data: {
          meetingId: meeting.id,
          provider: "livekit",
          providerEgressId: egressRes.data.egress_id,
          status: "PROCESSING",
          startedById: actor.user.id,
          expiresAt,
        },
      });
      const nextCapture = setMeetingCaptureState(meeting.id, {
        recordingActive: true,
        recordingId: rec.id,
      });
      emitMeetingEvent(meeting.id, {
        kind: "capture-status",
        meetingId: meeting.id,
        recordingActive: true,
        transcribingActive: nextCapture.transcribingActive,
        recordingId: rec.id,
        actorName: actor.user.name,
      });
      await recordMeetingAudit({
        meetingId: meeting.id,
        actorUserId: actor.user.id,
        actorName: actor.user.name,
        action: "recording.started_cloud",
        targetId: rec.id,
      });
      return NextResponse.json(
        {
          data: serializeMeetingRecording(rec, actor.actorKey),
          captureState: nextCapture,
          mode: "cloud",
        },
        { status: 201 }
      );
    }

    // Authorized host browser capture mode (records locally and uploads privately on stop)
    const rec = await prisma.meetingRecording.create({
      data: {
        meetingId: meeting.id,
        provider: "local",
        status: "PROCESSING",
        startedById: actor.user.id,
        expiresAt,
      },
    });
    const nextCapture = setMeetingCaptureState(meeting.id, {
      recordingActive: true,
      recordingId: rec.id,
    });
    emitMeetingEvent(meeting.id, {
      kind: "capture-status",
      meetingId: meeting.id,
      recordingActive: true,
      transcribingActive: nextCapture.transcribingActive,
      recordingId: rec.id,
      actorName: actor.user.name,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "recording.started_local",
      targetId: rec.id,
    });
    return NextResponse.json(
      {
        data: serializeMeetingRecording(rec, actor.actorKey),
        captureState: nextCapture,
        mode: "local",
      },
      { status: 201 }
    );
  }

  if (body.action === "stop") {
    const capture = getMeetingCaptureState(meeting.id);
    const targetId = body.recordingId || capture.recordingId;
    if (targetId) {
      const rec = await prisma.meetingRecording.findUnique({
        where: { id: targetId },
      });
      if (rec?.providerEgressId) {
        await livekitStopEgress(rec.providerEgressId);
      }
    }
    const nextCapture = setMeetingCaptureState(meeting.id, {
      recordingActive: false,
      recordingId: null,
    });
    emitMeetingEvent(meeting.id, {
      kind: "capture-status",
      meetingId: meeting.id,
      recordingActive: false,
      transcribingActive: nextCapture.transcribingActive,
      recordingId: targetId,
      actorName: actor.user.name,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "recording.stopped",
      targetId: targetId ?? null,
    });
    return NextResponse.json({ captureState: nextCapture });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
