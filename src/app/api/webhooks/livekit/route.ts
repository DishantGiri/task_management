import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyLiveKitWebhook } from "@/lib/meetings/livekit";
import {
  emitMeetingEvent,
  setMeetingCaptureState,
} from "@/lib/meetings/realtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface LiveKitWebhookPayload {
  id?: string;
  event?: string;
  egressInfo?: {
    egressId?: string;
    roomName?: string;
    status?: number | string;
    error?: string;
    fileResults?: { filename?: string; location?: string; size?: number; duration?: number }[];
    streamResults?: { status?: number | string }[];
  };
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const authHeader = request.headers.get("authorization");

  const verification = verifyLiveKitWebhook(rawBody, authHeader);
  if (!verification.valid) {
    return NextResponse.json(
      { error: verification.error || "Unauthorized webhook" },
      { status: 401 }
    );
  }

  let payload: LiveKitWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as LiveKitWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid webhook JSON" }, { status: 400 });
  }

  const eventId = payload.id;
  const eventType = payload.event || "unknown";
  if (!eventId) {
    return NextResponse.json({ error: "Missing event id" }, { status: 400 });
  }

  // Idempotent deduplication: retried provider webhooks are safely ignored
  try {
    await prisma.meetingWebhookEvent.create({
      data: {
        provider: "livekit",
        eventId,
        eventType,
        payload: payload as unknown as object,
      },
    });
  } catch {
    return NextResponse.json({ ok: true, deduplicated: true });
  }

  const egress = payload.egressInfo;
  if (egress?.egressId) {
    const rec = await prisma.meetingRecording.findUnique({
      where: { providerEgressId: egress.egressId },
    });
    if (rec) {
      if (eventType === "egress_ended") {
        const file = egress.fileResults?.[0];
        const failed = Boolean(egress.error);
        await prisma.meetingRecording.update({
          where: { id: rec.id },
          data: {
            status: failed ? "FAILED" : "READY",
            externalUrl: file?.location ?? rec.externalUrl,
            fileSize: file?.size ? Number(file.size) : rec.fileSize,
            durationSec: file?.duration
              ? Math.round(Number(file.duration) / 1e9)
              : rec.durationSec,
            completedAt: new Date(),
            errorMessage: egress.error ?? null,
          },
        });
        const nextCapture = setMeetingCaptureState(rec.meetingId, {
          recordingActive: false,
          recordingId: null,
        });
        emitMeetingEvent(rec.meetingId, {
          kind: "capture-status",
          meetingId: rec.meetingId,
          recordingActive: false,
          transcribingActive: nextCapture.transcribingActive,
          recordingId: rec.id,
          actorName: "Cloud Recorder",
        });
      }
    } else if (egress.roomName) {
      const meeting = await prisma.meeting.findFirst({
        where: { livekitRoomName: egress.roomName },
      });
      if (meeting && meeting.broadcastEgressId === egress.egressId) {
        if (eventType === "egress_ended") {
          await prisma.meeting.update({
            where: { id: meeting.id },
            data: {
              broadcastStatus: egress.error ? "FAILED" : "STOPPED",
            },
          });
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
