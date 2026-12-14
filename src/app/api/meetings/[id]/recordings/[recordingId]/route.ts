import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canActorAccessArtifacts,
  isMeetingHostOrCoHost,
  recordMeetingAudit,
  resolveMeetingActor,
  verifyArtifactToken,
} from "@/lib/meetings/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RECORDINGS_DIR = path.join(process.cwd(), "uploads", "meetings");

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; recordingId: string }> }
) {
  const { id, recordingId } = await context.params;
  const token = request.nextUrl.searchParams.get("token");
  const download = request.nextUrl.searchParams.get("download") === "1";

  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const recording = await prisma.meetingRecording.findFirst({
    where: { id: recordingId, meetingId: meeting.id },
  });
  if (!recording) {
    return NextResponse.json({ error: "Recording not found" }, { status: 404 });
  }

  // Enforce deletion & retention immediately
  if (
    recording.deletedAt ||
    recording.status === "DELETED" ||
    (recording.expiresAt && recording.expiresAt.getTime() <= Date.now())
  ) {
    return NextResponse.json(
      { error: "This recording has been deleted or expired." },
      { status: 410 }
    );
  }

  // Authorize via signed short-lived token OR active session check
  let authorized = false;
  if (token) {
    const verified = verifyArtifactToken(token, recording.id);
    if (verified) {
      authorized = true;
    }
  }
  if (!authorized) {
    const actor = await resolveMeetingActor(
      meeting.id,
      request.headers.get("x-meeting-guest-token")
    );
    authorized = await canActorAccessArtifacts(meeting, actor);
  }
  if (!authorized) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (recording.externalUrl && !recording.storagePath) {
    return NextResponse.redirect(recording.externalUrl);
  }
  if (!recording.storagePath) {
    return NextResponse.json(
      { error: "Recording file is not ready yet." },
      { status: 404 }
    );
  }

  const safeName = path.basename(recording.storagePath);
  const fullPath = path.join(RECORDINGS_DIR, safeName);

  try {
    const buffer = await fs.readFile(fullPath);
    const mimeType = recording.mimeType || "video/webm";
    const ext = mimeType.includes("mp4") ? "mp4" : "webm";
    const fileName = `${meeting.code}-recording.${ext}`;

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store",
        "Content-Disposition": download
          ? `attachment; filename="${fileName}"`
          : `inline; filename="${fileName}"`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Recording file is no longer available." },
      { status: 410 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; recordingId: string }> }
) {
  const { id, recordingId } = await context.params;
  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const actor = await resolveMeetingActor(meeting.id);
  if (!actor.user || !isMeetingHostOrCoHost(meeting, actor)) {
    return NextResponse.json(
      { error: "Only hosts or workspace admins can delete recordings." },
      { status: 403 }
    );
  }

  const recording = await prisma.meetingRecording.findFirst({
    where: { id: recordingId, meetingId: meeting.id },
  });
  if (!recording) {
    return NextResponse.json({ error: "Recording not found" }, { status: 404 });
  }

  if (recording.storagePath) {
    const fullPath = path.join(
      RECORDINGS_DIR,
      path.basename(recording.storagePath)
    );
    await fs.unlink(fullPath).catch(() => {});
  }

  await prisma.meetingRecording.update({
    where: { id: recording.id },
    data: {
      status: "DELETED",
      deletedAt: new Date(),
      storagePath: null,
      externalUrl: null,
    },
  });

  await recordMeetingAudit({
    meetingId: meeting.id,
    actorUserId: actor.user.id,
    actorName: actor.user.name,
    action: "recording.deleted",
    targetId: recording.id,
  });

  return NextResponse.json({ ok: true });
}
