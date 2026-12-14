import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  canAccessProject,
  createNotification,
  getCurrentUser,
} from "@/lib/permissions";
import {
  getE2eeRestrictions,
  getMeetingCapabilities,
} from "@/lib/meetings/capabilities";
import {
  canUserSeeMeeting,
  generateInviteToken,
  generateMeetingCode,
  generateSipPin,
  recordMeetingAudit,
} from "@/lib/meetings/security";
import {
  MEETING_SUMMARY_INCLUDE,
  serializeMeetingSummary,
} from "@/lib/meetings/serializers";
import { getLiveMeetingCounts } from "@/lib/meetings/realtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const scope = searchParams.get("scope") || "all";
  const projectId = searchParams.get("projectId") || undefined;
  const taskId = searchParams.get("taskId") || undefined;
  const q = (searchParams.get("q") || "").trim();

  if (projectId && !(await canAccessProject(user, projectId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const now = new Date();
  const where: Record<string, unknown> = {};

  if (projectId) where.projectId = projectId;
  if (taskId) where.taskId = taskId;
  if (q) {
    where.OR = [
      { title: { contains: q } },
      { code: { contains: q.toLowerCase() } },
    ];
  }

  if (scope === "live") {
    where.status = "LIVE";
  } else if (scope === "upcoming") {
    where.status = { in: ["SCHEDULED", "LIVE"] };
    where.cancelledAt = null;
  } else if (scope === "past") {
    where.OR = [
      { status: { in: ["ENDED", "CANCELLED"] } },
      { startsAt: { lt: new Date(now.getTime() - 4 * 60 * 60 * 1000) } },
    ];
  }

  const rows = await prisma.meeting.findMany({
    where,
    include: MEETING_SUMMARY_INCLUDE,
    orderBy: [{ status: "asc" }, { startsAt: scope === "past" ? "desc" : "asc" }],
    take: 100,
  });

  // Filter strictly by server-side authorization
  const visibleRows = [];
  for (const row of rows) {
    if (await canUserSeeMeeting(user, row)) {
      visibleRows.push(row);
    }
  }

  const liveCounts = getLiveMeetingCounts(visibleRows.map((r) => r.id));
  const data = visibleRows.map((r) =>
    serializeMeetingSummary(r, liveCounts.get(r.id) ?? 0)
  );

  return NextResponse.json({
    data,
    capabilities: getMeetingCapabilities(),
  });
}

const createMeetingSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  startNow: z.boolean().default(false),
  startsAt: z.string().datetime().optional(),
  durationMin: z.number().int().min(5).max(480).default(45),
  timezone: z.string().trim().min(1).max(64).default("UTC"),
  recurrence: z
    .enum(["NONE", "DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY"])
    .default("NONE"),
  recurrenceEndAt: z.string().datetime().nullable().optional(),
  remindMinutes: z.number().int().min(0).max(1440).default(10),
  projectId: z.string().min(1).nullable().optional(),
  taskId: z.string().min(1).nullable().optional(),
  departmentId: z.string().min(1).nullable().optional(),
  accessPolicy: z
    .enum(["WORKSPACE_ONLY", "INVITED_ONLY", "GUEST_ALLOWED"])
    .default("WORKSPACE_ONLY"),
  waitingRoomEnabled: z.boolean().default(true),
  encryptionMode: z.enum(["STANDARD_DTLS", "E2EE"]).default("STANDARD_DTLS"),
  retentionDays: z.number().int().min(1).max(3650).default(90),
  allowChat: z.boolean().default(true),
  allowScreenShare: z.boolean().default(true),
  allowReactions: z.boolean().default(true),
  allowPolls: z.boolean().default(true),
  allowQa: z.boolean().default(true),
  allowMic: z.boolean().default(true),
  allowCamera: z.boolean().default(true),
  allowGuestChat: z.boolean().default(true),
  allowGuestHistory: z.boolean().default(false),
  autoRecord: z.boolean().default(false),
  autoTranscribe: z.boolean().default(false),
  allowAiNotes: z.boolean().default(true),
  inviteUserIds: z.array(z.string().min(1)).max(100).optional(),
  inviteEmails: z.array(z.string().email()).max(50).optional(),
});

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

  const parsed = createMeetingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid meeting details", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  let resolvedProjectId = input.projectId ?? null;
  let resolvedTaskId = input.taskId ?? null;

  if (resolvedTaskId) {
    const task = await prisma.task.findUnique({
      where: { id: resolvedTaskId },
      select: { id: true, projectId: true },
    });
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    if (!(await canAccessProject(user, task.projectId))) {
      return NextResponse.json(
        { error: "No access to the linked task's project" },
        { status: 403 }
      );
    }
    resolvedProjectId = task.projectId;
  } else if (resolvedProjectId) {
    if (!(await canAccessProject(user, resolvedProjectId))) {
      return NextResponse.json(
        { error: "No access to the selected project" },
        { status: 403 }
      );
    }
  }

  const caps = getMeetingCapabilities();
  const encryptionMode =
    input.encryptionMode === "E2EE" && caps.e2eeSupported
      ? "E2EE"
      : "STANDARD_DTLS";
  const e2ee = getE2eeRestrictions(encryptionMode);

  const now = new Date();
  const startsAt = input.startNow
    ? now
    : input.startsAt
    ? new Date(input.startsAt)
    : now;

  // Generate a unique Google Meet-style code
  let code = generateMeetingCode();
  for (let i = 0; i < 5; i++) {
    const exists = await prisma.meeting.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!exists) break;
    code = generateMeetingCode();
  }

  const meeting = await prisma.meeting.create({
    data: {
      code,
      title: input.title,
      description: input.description ?? null,
      hostId: user.id,
      projectId: resolvedProjectId,
      taskId: resolvedTaskId,
      departmentId: input.departmentId ?? null,
      status: input.startNow ? "LIVE" : "SCHEDULED",
      startsAt,
      endsAt: new Date(startsAt.getTime() + input.durationMin * 60_000),
      durationMin: input.durationMin,
      timezone: input.timezone,
      recurrence: input.recurrence,
      recurrenceEndAt: input.recurrenceEndAt
        ? new Date(input.recurrenceEndAt)
        : null,
      remindMinutes: input.remindMinutes,
      startedAt: input.startNow ? now : null,
      accessPolicy: input.accessPolicy,
      waitingRoomEnabled: input.waitingRoomEnabled,
      encryptionMode,
      retentionDays: input.retentionDays,
      allowChat: input.allowChat,
      allowScreenShare: input.allowScreenShare,
      allowReactions: input.allowReactions,
      allowPolls: input.allowPolls,
      allowQa: input.allowQa,
      allowMic: input.allowMic,
      allowCamera: input.allowCamera,
      allowGuestChat: input.allowGuestChat,
      allowGuestHistory: input.allowGuestHistory,
      autoRecord: e2ee.canServerRecord ? input.autoRecord : false,
      autoTranscribe: e2ee.canServerTranscribe ? input.autoTranscribe : false,
      allowAiNotes: e2ee.canUseAiNotes ? input.allowAiNotes : false,
      mediaProvider: caps.mediaTransport,
      livekitRoomName: `tq-${code}`,
      sipPin: caps.sipDialInConfigured ? generateSipPin() : null,
      participants: {
        create: {
          userId: user.id,
          displayName: user.name,
          email: user.email,
          role: "HOST",
          status: "ADMITTED",
        },
      },
    },
    include: MEETING_SUMMARY_INCLUDE,
  });

  // Create invitations for invited workspace users & external emails
  const inviteUserIds = Array.from(
    new Set((input.inviteUserIds ?? []).filter((id) => id !== user.id))
  );
  if (inviteUserIds.length > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: inviteUserIds }, status: "ACTIVE" },
      select: { id: true, email: true },
    });
    for (const u of users) {
      await prisma.meetingInvite.create({
        data: {
          meetingId: meeting.id,
          token: generateInviteToken(),
          userId: u.id,
          email: u.email.toLowerCase(),
          role: "PARTICIPANT",
          createdById: user.id,
        },
      });
      await createNotification({
        userId: u.id,
        actorId: user.id,
        type: "MEETING",
        title: input.startNow
          ? `${user.name} started a meeting`
          : `Invited to ${meeting.title}`,
        message: input.startNow
          ? `Join "${meeting.title}" now`
          : `${user.name} scheduled "${meeting.title}"`,
        link: `/meet/${meeting.code}`,
        taskId: resolvedTaskId ?? undefined,
      }).catch(() => {});
    }
  }

  for (const email of Array.from(new Set(input.inviteEmails ?? []))) {
    await prisma.meetingInvite.create({
      data: {
        meetingId: meeting.id,
        token: generateInviteToken(),
        email: email.toLowerCase().trim(),
        role: "GUEST",
        expiresAt: new Date(
          startsAt.getTime() + (input.durationMin + 24 * 60) * 60_000
        ),
        createdById: user.id,
      },
    });
  }

  await recordMeetingAudit({
    meetingId: meeting.id,
    actorUserId: user.id,
    actorName: user.name,
    action: input.startNow ? "meeting.started_instant" : "meeting.scheduled",
    metadata: {
      accessPolicy: meeting.accessPolicy,
      encryptionMode: meeting.encryptionMode,
      projectId: resolvedProjectId,
      taskId: resolvedTaskId,
    },
  });

  return NextResponse.json(
    {
      data: serializeMeetingSummary(meeting, 0),
      capabilities: caps,
    },
    { status: 201 }
  );
}
