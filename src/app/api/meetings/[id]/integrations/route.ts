import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getE2eeRestrictions,
  getMeetingCapabilities,
} from "@/lib/meetings/capabilities";
import { buildMeetingIcs } from "@/lib/meetings/ics";
import {
  livekitDialSipParticipant,
  livekitStartRtmpBroadcast,
  livekitStopEgress,
} from "@/lib/meetings/livekit";
import { emitMeetingEvent } from "@/lib/meetings/realtime";
import {
  canUserSeeMeeting,
  isMeetingHostOrCoHost,
  recordMeetingAudit,
  resolveMeetingActor,
} from "@/lib/meetings/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const format = request.nextUrl.searchParams.get("format") || "ics";

  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
    include: { host: { select: { name: true, email: true } } },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const actor = await resolveMeetingActor(meeting.id);
  if (actor.user) {
    const allowed = await canUserSeeMeeting(actor.user, meeting);
    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else if (meeting.accessPolicy !== "GUEST_ALLOWED") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (format === "ics") {
    const origin =
      process.env.NEXTAUTH_URL ||
      request.nextUrl.origin ||
      "https://taskquay.com";
    const joinUrl = `${origin.replace(/\/$/, "")}/meet/${meeting.code}`;
    const ics = buildMeetingIcs({
      id: meeting.id,
      code: meeting.code,
      title: meeting.title,
      description: meeting.description,
      startsAt: meeting.startsAt,
      durationMin: meeting.durationMin,
      timezone: meeting.timezone,
      recurrence: meeting.recurrence,
      recurrenceEndAt: meeting.recurrenceEndAt,
      remindMinutes: meeting.remindMinutes,
      joinUrl,
      organizerName: meeting.host.name,
      organizerEmail: meeting.host.email,
      cancelled: meeting.status === "CANCELLED",
    });

    const safeFile =
      meeting.title.replace(/[^\w\- ]+/g, "").trim() || `meeting-${meeting.code}`;

    return new Response(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFile}.ics"`,
      },
    });
  }

  return NextResponse.json({ capabilities: getMeetingCapabilities() });
}

const integrationActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("broadcast-start"),
    rtmpUrl: z
      .string()
      .trim()
      .refine(
        (v) => v.startsWith("rtmp://") || v.startsWith("rtmps://"),
        "Must be an rtmp:// or rtmps:// ingest URL"
      ),
    publicUrl: z.string().url().optional(),
    confirmedPublicBroadcast: z.literal(true),
  }),
  z.object({
    action: z.literal("broadcast-stop"),
  }),
  z.object({
    action: z.literal("sip-dial"),
    phoneNumber: z.string().trim().min(6).max(24),
    displayName: z.string().trim().min(1).max(80).default("Phone Participant"),
  }),
  z.object({
    action: z.literal("calendar-sync"),
    provider: z.enum(["google", "outlook"]),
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
    return NextResponse.json({ error: "Host permission required" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = integrationActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid integration request", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const caps = getMeetingCapabilities();
  const e2ee = getE2eeRestrictions(meeting.encryptionMode);
  const roomName = meeting.livekitRoomName || `tq-${meeting.code}`;

  if (input.action === "broadcast-start") {
    if (!e2ee.canUseRtmpBroadcast) {
      return NextResponse.json({ error: e2ee.reason }, { status: 403 });
    }
    if (!caps.rtmpBroadcastConfigured) {
      return NextResponse.json(
        {
          error:
            "RTMP/YouTube streaming requires LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and LIVEKIT_EGRESS_ENABLED=true.",
        },
        { status: 503 }
      );
    }

    const res = await livekitStartRtmpBroadcast({
      roomName,
      rtmpUrl: input.rtmpUrl,
    });
    if (!res.ok || !res.data?.egress_id) {
      return NextResponse.json(
        { error: res.error || "Failed to start RTMP broadcast." },
        { status: 502 }
      );
    }

    await prisma.meeting.update({
      where: { id: meeting.id },
      data: {
        broadcastStatus: "LIVE",
        broadcastEgressId: res.data.egress_id,
        broadcastUrl: input.publicUrl ?? null,
      },
    });
    emitMeetingEvent(meeting.id, {
      kind: "capture-status",
      meetingId: meeting.id,
      recordingActive: false,
      transcribingActive: false,
      broadcastStatus: "LIVE",
      actorName: actor.user.name,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "broadcast.started",
      metadata: { publicUrl: input.publicUrl ?? null },
    });
    return NextResponse.json({ ok: true, status: "LIVE" });
  }

  if (input.action === "broadcast-stop") {
    if (meeting.broadcastEgressId) {
      await livekitStopEgress(meeting.broadcastEgressId);
    }
    await prisma.meeting.update({
      where: { id: meeting.id },
      data: { broadcastStatus: "STOPPED" },
    });
    emitMeetingEvent(meeting.id, {
      kind: "capture-status",
      meetingId: meeting.id,
      recordingActive: false,
      transcribingActive: false,
      broadcastStatus: "STOPPED",
      actorName: actor.user.name,
    });
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "broadcast.stopped",
    });
    return NextResponse.json({ ok: true, status: "STOPPED" });
  }

  if (input.action === "sip-dial") {
    if (!e2ee.canUseSipPhone) {
      return NextResponse.json({ error: e2ee.reason }, { status: 403 });
    }
    if (!caps.sipDialInConfigured) {
      return NextResponse.json(
        {
          error:
            "Phone dial-out requires LiveKit credentials and LIVEKIT_SIP_TRUNK_ID.",
        },
        { status: 503 }
      );
    }
    const res = await livekitDialSipParticipant({
      roomName,
      phoneNumber: input.phoneNumber,
      displayName: input.displayName,
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: res.error || "SIP dial-out failed" },
        { status: 502 }
      );
    }
    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "sip.dial_out",
      metadata: { displayName: input.displayName },
    });
    return NextResponse.json({ ok: true, data: res.data });
  }

  // calendar-sync
  if (input.provider === "google" && !caps.googleCalendarConfigured) {
    return NextResponse.json(
      {
        error:
          "Google Calendar OAuth sync requires GOOGLE_CALENDAR_CLIENT_ID and GOOGLE_CALENDAR_CLIENT_SECRET. Download the .ics invitation as a fallback.",
      },
      { status: 503 }
    );
  }
  if (input.provider === "outlook" && !caps.outlookCalendarConfigured) {
    return NextResponse.json(
      {
        error:
          "Microsoft Outlook Graph sync requires MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET. Download the .ics invitation as a fallback.",
      },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: false,
    error:
      "OAuth user calendar token exchange is not yet connected for this account. Use the downloadable .ics invitation.",
  }, { status: 501 });
}
