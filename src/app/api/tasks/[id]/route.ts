import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessProject, getCurrentUser } from "@/lib/permissions";
import { deleteTaskAction, updateTaskAction } from "@/actions/tasks";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      project: {
        select: {
          id: true,
          code: true,
          name: true,
          color: true,
          managerId: true,
          members: { select: { userId: true, role: true } },
          customFields: {
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: {
              id: true,
              projectId: true,
              name: true,
              fieldType: true,
              options: true,
              required: true,
              position: true,
            },
          },
        },
      },
      parent: { select: { id: true, taskKey: true, title: true, assigneeId: true } },
      creator: {
        select: { id: true, name: true, email: true, avatarUrl: true, designation: true, role: true },
      },
      qaBypassedBy: {
        select: { id: true, name: true, avatarUrl: true },
      },
      completedBy: {
        select: { id: true, name: true, avatarUrl: true },
      },
      assignee: {
        select: { id: true, name: true, email: true, avatarUrl: true, designation: true, role: true },
      },
      collaborators: {
        include: {
          user: {
            select: { id: true, name: true, email: true, avatarUrl: true, designation: true, role: true },
          },
        },
      },
      tags: { include: { tag: true } },
      subtasks: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          taskKey: true,
          title: true,
          status: true,
          priority: true,
          progress: true,
          startDate: true,
          dueDate: true,
          assigneeId: true,
          assignee: {
            select: { id: true, name: true, email: true, avatarUrl: true, designation: true, role: true },
          },
          links: {
            orderBy: { createdAt: "desc" },
            select: { id: true, title: true, url: true, addedById: true },
          },
          attachments: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              fileName: true,
              fileUrl: true,
              mimeType: true,
              fileSize: true,
              uploadedById: true,
            },
          },
          _count: { select: { subtasks: true, comments: true, attachments: true, links: true } },
        },
      },
      dependencies: {
        include: {
          dependsOn: { select: { id: true, taskKey: true, title: true, status: true } },
        },
      },
      comments: {
        orderBy: { createdAt: "asc" },
        include: {
          author: {
            select: { id: true, name: true, email: true, avatarUrl: true, designation: true, role: true },
          },
          reactions: {
            orderBy: { createdAt: "asc" },
            include: {
              user: { select: { id: true, name: true } },
            },
          },
        },
      },
      watchers: {
        include: {
          user: {
            select: { id: true, name: true, avatarUrl: true },
          },
        },
      },
      customFieldValues: {
        select: { fieldId: true, value: true },
      },
      attachments: {
        orderBy: { createdAt: "desc" },
        include: {
          uploadedBy: {
            select: { id: true, name: true, email: true, avatarUrl: true, designation: true, role: true },
          },
        },
      },
      links: {
        orderBy: { createdAt: "desc" },
        include: {
          addedBy: {
            select: { id: true, name: true, email: true, avatarUrl: true, designation: true, role: true },
          },
        },
      },
      _count: { select: { subtasks: true, comments: true, attachments: true, links: true } },
    },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  // Inline access check (avoids an extra DB round-trip to canAccessProject)
  const hasInlineAccess =
    user.role === "ADMIN" ||
    task.project.managerId === user.id ||
    task.project.members.some((m) => m.userId === user.id) ||
    task.assigneeId === user.id ||
    task.creatorId === user.id ||
    task.collaborators.some((c) => c.userId === user.id);

  if (!hasInlineAccess) {
    const fallbackAccess = await canAccessProject(user, task.projectId);
    if (!fallbackAccess) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  return NextResponse.json({
    data: {
      ...task,
      project: {
        id: task.project.id,
        code: task.project.code,
        name: task.project.name,
        color: task.project.color,
        managerId: task.project.managerId,
        isProjectLead:
          task.project.managerId === user.id ||
          task.project.members.some(
            (m) => m.userId === user.id && m.role === "LEAD"
          ),
        memberIds: Array.from(
          new Set([
            task.project.managerId,
            ...task.project.members.map((m) => m.userId),
          ])
        ),
      },
      customFields: task.project.customFields.map((f) => ({
        ...f,
        options: Array.isArray(f.options)
          ? (f.options as unknown[]).map((o) => String(o))
          : [],
      })),
      activityLogs: [],
    },
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await request.json();
  const result = await updateTaskAction({ ...body, id });
  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json(result);
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await deleteTaskAction(id);
  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json(result);
}
