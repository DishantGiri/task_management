import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canCreateTaskInProject, createNotification } from "@/lib/permissions";
import { getE2eeRestrictions } from "@/lib/meetings/capabilities";
import {
  answerTranscriptQuestion,
  generateGroundedMeetingNotes,
} from "@/lib/meetings/ai";
import {
  canActorAccessArtifacts,
  recordMeetingAudit,
  resolveMeetingActor,
} from "@/lib/meetings/security";
import {
  serializeAiNote,
  serializeTranscriptSegment,
} from "@/lib/meetings/serializers";
import type { MeetingAiActionItem } from "@/lib/meetings/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const aiActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("generate"),
  }),
  z.object({
    action: z.literal("ask"),
    question: z.string().trim().min(2).max(500),
  }),
  z.object({
    action: z.literal("create-task"),
    noteId: z.string().min(1),
    actionItemId: z.string().min(1),
    projectId: z.string().min(1),
    title: z.string().trim().min(2).max(255),
    description: z.string().trim().max(4000).optional(),
    assigneeId: z.string().nullable().optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
    dueDate: z.string().nullable().optional(),
    confirmed: z.literal(true),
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
  if (!actor.user || !(await canActorAccessArtifacts(meeting, actor))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const e2ee = getE2eeRestrictions(meeting.encryptionMode);
  if (!e2ee.canUseAiNotes || !meeting.allowAiNotes) {
    return NextResponse.json(
      {
        error:
          e2ee.reason || "AI meeting notes are disabled by this meeting's policy.",
      },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = aiActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Invalid AI request. Creating a task requires explicit user confirmation.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const input = parsed.data;

  if (input.action === "generate") {
    const segRows = await prisma.meetingTranscriptSegment.findMany({
      where: { meetingId: meeting.id },
      orderBy: [{ offsetSec: "asc" }, { createdAt: "asc" }],
      take: 1000,
    });
    const segments = segRows.map(serializeTranscriptSegment);
    const generated = await generateGroundedMeetingNotes({
      title: meeting.title,
      segments,
    });

    const note = await prisma.meetingAiNote.create({
      data: {
        meetingId: meeting.id,
        summary: generated.summary,
        decisions: generated.decisions as unknown as object,
        actionItems: generated.actionItems as unknown as object,
        provider: generated.provider,
        generatedById: actor.user.id,
      },
    });

    await recordMeetingAudit({
      meetingId: meeting.id,
      actorUserId: actor.user.id,
      actorName: actor.user.name,
      action: "ai.notes_generated",
      targetId: note.id,
      metadata: {
        provider: generated.provider,
        segmentCount: segments.length,
      },
    });

    return NextResponse.json({ data: serializeAiNote(note) }, { status: 201 });
  }

  if (input.action === "ask") {
    const segRows = await prisma.meetingTranscriptSegment.findMany({
      where: { meetingId: meeting.id },
      orderBy: [{ offsetSec: "asc" }, { createdAt: "asc" }],
      take: 1000,
    });
    const result = await answerTranscriptQuestion({
      title: meeting.title,
      question: input.question,
      segments: segRows.map(serializeTranscriptSegment),
    });
    return NextResponse.json({ data: result });
  }

  // Explicit user-confirmed conversion of a reviewed AI action item into a Taskquay task
  const note = await prisma.meetingAiNote.findFirst({
    where: { id: input.noteId, meetingId: meeting.id },
  });
  if (!note) {
    return NextResponse.json({ error: "AI note not found" }, { status: 404 });
  }

  const canCreate = await canCreateTaskInProject(actor.user, input.projectId);
  if (!canCreate) {
    return NextResponse.json(
      { error: "You do not have permission to create tasks in that project." },
      { status: 403 }
    );
  }

  const items = Array.isArray(note.actionItems)
    ? (note.actionItems as unknown as MeetingAiActionItem[])
    : [];
  const targetIdx = items.findIndex((item) => item.id === input.actionItemId);
  if (targetIdx < 0) {
    return NextResponse.json({ error: "Action item not found" }, { status: 404 });
  }

  // Idempotency guard: never create duplicate tasks for the same confirmed item
  if (items[targetIdx].convertedTaskId) {
    const existingTask = await prisma.task.findUnique({
      where: { id: items[targetIdx].convertedTaskId! },
      select: { id: true, taskKey: true, title: true, projectId: true },
    });
    if (existingTask) {
      return NextResponse.json({
        data: existingTask,
        alreadyCreated: true,
      });
    }
  }

  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { id: true, code: true },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const taskCount = await prisma.task.count({ where: { projectId: project.id } });
  const taskKey = `${project.code}-${taskCount + 1}-${Math.floor(Math.random() * 90 + 10)}`;

  const createdTask = await prisma.task.create({
    data: {
      taskKey,
      title: input.title,
      description:
        input.description ||
        `Created from Taskquay Meeting "${meeting.title}" (${meeting.code}).\n\nSource quote: "${items[targetIdx].sourceQuote}"`,
      priority: input.priority,
      projectId: project.id,
      assigneeId: input.assigneeId || null,
      creatorId: actor.user.id,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
    },
    select: { id: true, taskKey: true, title: true, projectId: true },
  });

  const updatedItems = [...items];
  updatedItems[targetIdx] = {
    ...updatedItems[targetIdx],
    title: input.title,
    convertedTaskId: createdTask.id,
  };

  await prisma.meetingAiNote.update({
    where: { id: note.id },
    data: { actionItems: updatedItems as unknown as object },
  });

  if (input.assigneeId && input.assigneeId !== actor.user.id) {
    await createNotification({
      userId: input.assigneeId,
      actorId: actor.user.id,
      type: "TASK_ASSIGNED",
      title: `Assigned task from meeting: ${createdTask.title}`,
      message: `${actor.user.name} created ${createdTask.taskKey} from "${meeting.title}"`,
      link: `/projects/${project.id}?task=${createdTask.id}`,
      taskId: createdTask.id,
    }).catch(() => {});
  }

  await recordMeetingAudit({
    meetingId: meeting.id,
    actorUserId: actor.user.id,
    actorName: actor.user.name,
    action: "ai.action_item_converted_to_task",
    targetId: createdTask.id,
    metadata: { taskKey: createdTask.taskKey, actionItemId: input.actionItemId },
  });

  return NextResponse.json({ data: createdTask }, { status: 201 });
}
