import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/permissions";
import {
  generateInviteToken,
  isMeetingHostOrCoHost,
  recordMeetingAudit,
  resolveMeetingActor,
} from "@/lib/meetings/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createInviteSchema = z.object({
  email: z.string().email().optional(),
  userId: z.string().min(1).optional(),
  role: z
    .enum(["CO_HOST", "PARTICIPANT", "GUEST", "VIEW_ONLY"])
    .default("GUEST"),
  expiresInHours: z.number().int().min(1).max(720).nullable().optional(),
  maxUses: z.number().int().min(1).max(500).nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
    select: { id: true, hostId: true },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  const actor = await resolveMeetingActor(meeting.id);
  if (!isMeetingHostOrCoHost(meeting, actor)) {
    return NextResponse.json({ error: "Host permission required" }, { status: 403 });
  }

  const invites = await prisma.meetingInvite.findMany({
    where: { meetingId: meeting.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ data: invites });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
    select: { id: true, code: true, title: true, hostId: true },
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

  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid invite request", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const expiresAt = input.expiresInHours
    ? new Date(Date.now() + input.expiresInHours * 3600_000)
    : null;

  const invite = await prisma.meetingInvite.create({
    data: {
      meetingId: meeting.id,
      token: generateInviteToken(),
      email: input.email?.toLowerCase().trim() ?? null,
      userId: input.userId ?? null,
      role: input.role,
      maxUses: input.maxUses ?? null,
      expiresAt,
      createdById: actor.user.id,
    },
  });

  if (input.userId) {
    await createNotification({
      userId: input.userId,
      actorId: actor.user.id,
      type: "MEETING",
      title: `Invited to ${meeting.title}`,
      message: `${actor.user.name} invited you to join "${meeting.title}"`,
      link: `/meet/${meeting.code}?invite=${invite.token}`,
    }).catch(() => {});
  }

  await recordMeetingAudit({
    meetingId: meeting.id,
    actorUserId: actor.user.id,
    actorName: actor.user.name,
    action: "invite.created",
    targetId: invite.id,
    metadata: { role: invite.role, email: invite.email, maxUses: invite.maxUses },
  });

  return NextResponse.json({ data: invite }, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const inviteId = request.nextUrl.searchParams.get("inviteId");
  if (!inviteId) {
    return NextResponse.json({ error: "inviteId required" }, { status: 400 });
  }

  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
    select: { id: true, hostId: true },
  });
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  const actor = await resolveMeetingActor(meeting.id);
  if (!actor.user || !isMeetingHostOrCoHost(meeting, actor)) {
    return NextResponse.json({ error: "Host permission required" }, { status: 403 });
  }

  const inv = await prisma.meetingInvite.findFirst({
    where: { id: inviteId, meetingId: meeting.id },
  });
  if (!inv) {
    return NextResponse.json({ error: "Invite not found" }, { status: 404 });
  }

  await prisma.meetingInvite.update({
    where: { id: inv.id },
    data: { revokedAt: new Date() },
  });

  await recordMeetingAudit({
    meetingId: meeting.id,
    actorUserId: actor.user.id,
    actorName: actor.user.name,
    action: "invite.revoked",
    targetId: inv.id,
  });

  return NextResponse.json({ ok: true });
}
