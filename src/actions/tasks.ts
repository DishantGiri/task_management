"use server";

import { revalidatePath } from "next/cache";
import { unlink } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import {
  canUserMarkTaskComplete,
  isQaOrTester,
  validateTaskStatusTransition,
} from "@/lib/utils";
import { invalidateWorkspaceCache } from "@/lib/cache/redis";
import {
  emitNotificationSync,
  emitTaskRealtimeEvent,
} from "@/lib/notifications/emitter";
import {
  deleteTaskFromElastic,
  indexTaskToElastic,
} from "@/lib/search/elasticsearch";
import {
  canAccessProject,
  canCreateTaskInProject,
  canEditTask,
  createActivityLog,
  createNotification,
  generateNextTaskKey,
  recalculateParentProgress,
  requireAuth,
} from "@/lib/permissions";
import {
  commentCreateSchema,
  commentUpdateSchema,
  taskCreateSchema,
  taskUpdateSchema,
} from "@/lib/validations";
import type { Priority, TaskStatus } from "@prisma/client";
import type { TaskListItem } from "@/types";
import { deriveDefaultLinkTitle, normalizeTaskLinkUrl } from "@/lib/task-links";

function formatPerMemberSubtaskTitle(
  baseTitle: string,
  memberName: string
): string {
  const cleanTitle = baseTitle.trim();
  const cleanName = memberName.trim();
  const suffix = ` — ${cleanName}`;
  const full = `${cleanTitle}${suffix}`;
  if (full.length <= 200) return full;
  const maxBase = Math.max(2, 200 - suffix.length - 1);
  return `${cleanTitle.slice(0, maxBase).trimEnd()}…${suffix}`;
}

async function allocateSequentialTaskKeys(
  projectId: string,
  count: number,
  firstKey?: string
): Promise<string[]> {
  if (count <= 0) return [];
  const startKey = firstKey ?? (await generateNextTaskKey(projectId));
  const match = startKey.match(/^(.+)-(\d+)$/);
  const prefix = match?.[1] || "TSK";
  const startNum = match ? parseInt(match[2], 10) : 1;
  return Array.from({ length: count }, (_, idx) => `${prefix}-${startNum + idx}`);
}

const userSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  designation: true,
  role: true,
  status: true,
  department: { select: { id: true, name: true } },
};

function formatTaskActionError(err: unknown, fallback: string): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";
  const raw = err instanceof Error ? err.message : "";

  if (code === "P2000" || raw.includes("too long for the column")) {
    if (raw.toLowerCase().includes("title")) {
      return "Title is too long. Please keep it within 200 characters.";
    }
    return "One of the fields is too long. Please shorten your input and try again.";
  }
  if (code === "P2002") {
    return "A duplicate record already exists. Please try again.";
  }
  if (code === "P2025") {
    return "The requested task could not be found.";
  }
  if (raw.includes("Invalid `prisma.") || raw.includes("PrismaClient")) {
    return fallback;
  }
  return raw || fallback;
}

export async function createTaskAction(values: unknown) {
  try {
    const user = await requireAuth();
    const parsed = taskCreateSchema.safeParse(values);
    if (!parsed.success) {
      return { error: parsed.error.errors[0]?.message || "Invalid task data" };
    }

    const data = parsed.data;

    // Validate parent ticket hierarchy & non-archived project for subtasks
    let parentAssigneeId: string | null = null;
    if (data.parentId) {
      const parentTicket = await prisma.task.findUnique({
        where: { id: data.parentId },
        select: {
          id: true,
          projectId: true,
          parentId: true,
          assigneeId: true,
          project: { select: { status: true } },
        },
      });
      if (!parentTicket) {
        return { error: "Parent ticket not found." };
      }
      if (parentTicket.projectId !== data.projectId) {
        return { error: "Subtask must belong to the same project as its parent ticket." };
      }
      if (parentTicket.parentId) {
        return { error: "Nested subtasks are not allowed. Subtasks can only belong to a parent ticket." };
      }
      if (parentTicket.project.status === "ARCHIVED") {
        return { error: "Cannot add subtasks to a ticket in an archived project." };
      }
      parentAssigneeId = parentTicket.assigneeId;
    }

    const resolvedAssigneeId =
      data.assigneeId !== undefined
        ? data.assigneeId || null
        : data.parentId
        ? parentAssigneeId
        : null;

    // Parallelize permission check, task key generation, and max position query!
    const [allowed, taskKey, maxPos] = await Promise.all([
      canCreateTaskInProject(user, data.projectId, data.parentId),
      generateNextTaskKey(data.projectId),
      prisma.task.aggregate({
        where: {
          projectId: data.projectId,
          status: data.status,
          parentId: data.parentId || null,
        },
        _max: { position: true },
      }),
    ]);

    if (!allowed) {
      return {
        error: data.parentId
          ? "You can only create subtasks on tasks assigned to you."
          : "You do not have permission to create tasks in this project.",
      };
    }

    const initialProgress =
      data.status === "DONE"
        ? 100
        : data.status === "IN_REVIEW"
        ? 75
        : data.status === "IN_PROGRESS"
        ? 40
        : 0;

    const collaboratorIds = Array.from(
      new Set(data.collaboratorIds.filter((id) => id && id !== data.assigneeId))
    );

    if (
      data.priority === "MAYDAY" ||
      data.assigneeId ||
      collaboratorIds.length > 0
    ) {
      const proj = await prisma.project.findUnique({
        where: { id: data.projectId },
        select: {
          managerId: true,
          members: { select: { userId: true, role: true } },
        },
      });
      if (!proj) {
        return { error: "Project not found." };
      }

      if (data.priority === "MAYDAY") {
        const isProjectLead =
          proj.managerId === user.id ||
          proj.members.some((m) => m.userId === user.id && m.role === "LEAD");
        if (
          user.role !== "ADMIN" &&
          user.role !== "MANAGER" &&
          !isProjectLead
        ) {
          return {
            error:
              "Only Admins, Managers, or the Project Lead can set MAYDAY priority.",
          };
        }
      }

      const projectMemberSet = new Set([
        proj.managerId,
        ...proj.members.map((m) => m.userId),
      ]);
      if (
        data.assigneeId &&
        data.assigneeId !== parentAssigneeId &&
        !projectMemberSet.has(data.assigneeId)
      ) {
        return {
          error: "Only members of this project can be assigned to its tasks.",
        };
      }
      const invalidCollaborator = collaboratorIds.find(
        (id) => !projectMemberSet.has(id)
      );
      if (invalidCollaborator) {
        return {
          error: "Only members of this project can be added as collaborators.",
        };
      }
    }

    const task = await prisma.task.create({
      data: {
        taskKey,
        title: data.title.trim(),
        description: data.description?.trim() || null,
        projectId: data.projectId,
        parentId: data.parentId || null,
        status: data.status,
        priority: data.priority,
        position: (maxPos._max.position ?? -1) + 1,
        progress: initialProgress,
        startDate: data.startDate ? new Date(data.startDate) : null,
        dueDate: data.dueDate
          ? new Date(data.dueDate)
          : data.priority === "MAYDAY"
          ? new Date()
          : null,
        completedAt: data.status === "DONE" ? new Date() : null,
        completedById: data.status === "DONE" ? user.id : null,
        assigneeId: resolvedAssigneeId,
        creatorId: user.id,
        collaborators: {
          create: collaboratorIds.map((userId) => ({ userId })),
        },
        tags: {
          create: Array.from(new Set(data.tagIds)).map((tagId) => ({ tagId })),
        },
        dependencies: {
          create: Array.from(new Set(data.dependencyIds)).map((dependsOnId) => ({
            dependsOnId,
          })),
        },
      },
      include: {
        project: { select: { id: true, code: true, name: true, color: true } },
        assignee: { select: userSelect },
        collaborators: { include: { user: { select: userSelect } } },
        tags: {
          include: { tag: { select: { id: true, name: true, color: true } } },
        },
        subtasks: {
          include: {
            assignee: { select: userSelect },
            _count: {
              select: { subtasks: true, comments: true, attachments: true, links: true },
            },
          },
        },
        dependencies: {
          include: {
            dependsOn: {
              select: { id: true, taskKey: true, title: true, status: true },
            },
          },
        },
        _count: { select: { subtasks: true, comments: true, attachments: true, links: true } },
      },
    });

    const shouldSplitSubtasks =
      !data.parentId && Boolean(data.createSubtasksPerMember);
    const splitMemberIds = shouldSplitSubtasks
      ? Array.from(
          new Set(
            [data.assigneeId, ...collaboratorIds].filter((id): id is string =>
              Boolean(id)
            )
          )
        )
      : [];

    const splitMembers =
      splitMemberIds.length > 0
        ? await (async () => {
            const rows = await prisma.user.findMany({
              where: { id: { in: splitMemberIds } },
              select: { id: true, name: true },
            });
            const map = new Map(rows.map((r) => [r.id, r]));
            return splitMemberIds
              .map((id) => map.get(id))
              .filter((r): r is { id: string; name: string } => Boolean(r));
          })()
        : [];

    const splitKeys =
      splitMembers.length > 0
        ? (() => {
            const match = taskKey.match(/^(.+)-(\d+)$/);
            const prefix = match?.[1] || "TSK";
            const baseNum = match ? parseInt(match[2], 10) : 1;
            return splitMembers.map((_, idx) => `${prefix}-${baseNum + 1 + idx}`);
          })()
        : [];

    const createdSplitSubtasks =
      splitMembers.length > 0
        ? await prisma.$transaction(
            splitMembers.map((member, idx) =>
              prisma.task.create({
                data: {
                  taskKey: splitKeys[idx]!,
                  title: formatPerMemberSubtaskTitle(task.title, member.name),
                  projectId: data.projectId,
                  parentId: task.id,
                  status: "TODO",
                  priority: data.priority,
                  position: idx,
                  progress: 0,
                  startDate: task.startDate,
                  dueDate: task.dueDate,
                  assigneeId: member.id,
                  creatorId: user.id,
                },
                include: {
                  assignee: { select: userSelect },
                  _count: {
                    select: { subtasks: true, comments: true, attachments: true, links: true },
                  },
                },
              })
            )
          )
        : [];

    await invalidateWorkspaceCache();

    // Run non-blocking side effects (activity logs, notifications, parent progress, ES sync) in parallel
    void Promise.all([
      indexTaskToElastic({
        id: task.id,
        taskKey: task.taskKey,
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        projectId: task.projectId,
        projectName: task.project.name,
        projectColor: task.project.color,
        updatedAt: task.updatedAt.toISOString(),
      }),
      ...createdSplitSubtasks.map((sub) =>
        indexTaskToElastic({
          id: sub.id,
          taskKey: sub.taskKey,
          title: sub.title,
          description: sub.description,
          status: sub.status,
          priority: sub.priority,
          projectId: sub.projectId,
          projectName: task.project.name,
          projectColor: task.project.color,
          updatedAt: sub.updatedAt.toISOString(),
        })
      ),
      data.parentId || createdSplitSubtasks.length > 0
        ? recalculateParentProgress(data.parentId || task.id)
        : Promise.resolve(),
      createActivityLog({
        action: data.parentId ? "SUBTASK_ADDED" : "TASK_CREATED",
        entityType: "TASK",
        entityId: task.id,
        description: data.parentId
          ? `added subtask ${task.taskKey}: ${task.title}`
          : `created task ${task.taskKey}: ${task.title}`,
        actorId: user.id,
        projectId: data.projectId,
        taskId: data.parentId || task.id,
      }),
      ...(createdSplitSubtasks.length > 0
        ? [
            createActivityLog({
              action: "SUBTASK_ADDED",
              entityType: "TASK",
              entityId: task.id,
              description: `added ${createdSplitSubtasks.length} individual subtasks on ${task.taskKey}`,
              actorId: user.id,
              projectId: data.projectId,
              taskId: task.id,
            }),
          ]
        : []),
      task.assigneeId
        ? createNotification({
            userId: task.assigneeId,
            actorId: user.id,
            type: "TASK_ASSIGNED",
            title: `Assigned: ${task.taskKey}`,
            message: `${user.name} assigned you to "${task.title}".`,
            link: `/tasks?taskId=${task.parentId || task.id}`,
            taskId: task.id,
          })
        : Promise.resolve(),
      // Send direct subtask assignment notifications when split per member;
      // otherwise send standard collaborator notifications.
      ...(createdSplitSubtasks.length > 0
        ? createdSplitSubtasks.map((sub) =>
            sub.assigneeId
              ? createNotification({
                  userId: sub.assigneeId,
                  actorId: user.id,
                  type: "TASK_ASSIGNED",
                  title: `Assigned: ${sub.taskKey}`,
                  message: `${user.name} assigned you to "${sub.title}".`,
                  link: `/tasks?taskId=${task.id}`,
                  taskId: sub.id,
                })
              : Promise.resolve()
          )
        : collaboratorIds.map((collabId) =>
            createNotification({
              userId: collabId,
              actorId: user.id,
              type: "TASK_ASSIGNED",
              title: `Collaborator on ${task.taskKey}`,
              message: `${user.name} added you as a collaborator on "${task.title}".`,
              link: `/tasks?taskId=${task.parentId || task.id}`,
              taskId: task.id,
            })
          )),
    ]).catch(() => {});

    revalidatePath("/tasks");
    revalidatePath("/my-tasks");
    revalidatePath("/dashboard");
    revalidatePath("/calendar");
    revalidatePath(`/projects/${data.projectId}`);

    emitTaskRealtimeEvent({
      action: "created",
      projectId: task.projectId,
      taskId: task.id,
      parentId: task.parentId,
      actorId: user.id,
    });

    const allSubtasks =
      createdSplitSubtasks.length > 0 ? createdSplitSubtasks : task.subtasks;

    const serializedTask: TaskListItem = {
      ...task,
      startDate: task.startDate?.toISOString() ?? null,
      dueDate: task.dueDate?.toISOString() ?? null,
      completedAt: task.completedAt?.toISOString() ?? null,
      reminderAt: task.reminderAt?.toISOString() ?? null,
      qaBypassedAt: task.qaBypassedAt?.toISOString() ?? null,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
      subtasks: allSubtasks.map((s) => ({
        ...s,
        startDate: s.startDate?.toISOString() ?? null,
        dueDate: s.dueDate?.toISOString() ?? null,
      })),
      _count: {
        ...task._count,
        subtasks: allSubtasks.length,
      },
    };

    return {
      success: true,
      id: task.id,
      taskKey: task.taskKey,
      task: serializedTask,
    };
  } catch (err) {
    return { error: formatTaskActionError(err, "Failed to create task. Please try again.") };
  }
}

export async function updateTaskAction(values: unknown) {
  try {
    const user = await requireAuth();
    const parsed = taskUpdateSchema.safeParse(values);
    if (!parsed.success) {
      return { error: parsed.error.errors[0]?.message || "Invalid task update" };
    }

    const data = parsed.data;
    const perm = await canEditTask(user, data.id);
    if (!perm.allowed) {
      return { error: "You do not have permission to update this task." };
    }

    const existing = await prisma.task.findUnique({
      where: { id: data.id },
      include: {
        project: {
          select: {
            managerId: true,
            members: { where: { userId: user.id }, select: { role: true } },
          },
        },
        _count: { select: { subtasks: true } },
        subtasks: { select: { status: true } },
        dependencies: {
          include: {
            dependsOn: { select: { id: true, taskKey: true, status: true } },
          },
        },
      },
    });
    if (!existing) return { error: "Task not found." };

    const isProjectManagerOrLead =
      existing.project.managerId === user.id ||
      existing.project.members.some((m) => m.role === "LEAD");

    const updateData: Record<string, unknown> = {};

    // Employees without fullEdit can update status (and description/title on their own subtasks)
    // Only run status-transition & QA-bypass logic when the status actually changes
    // (otherwise saving another field or reordering within the Done column would falsely
    // overwrite completedById and trigger a QA-bypass flag).
    if (data.status !== undefined && data.status !== existing.status) {
      const effectiveAssigneeId =
        perm.fullEdit && data.assigneeId !== undefined
          ? data.assigneeId
          : existing.assigneeId;
      const incompleteSubtasks = existing.subtasks.filter(
        (s) => s.status !== "DONE"
      ).length;
      const incompleteBlockers = existing.dependencies
        .filter((d) => {
          // If the user is also removing this dependency in the same save, don't block on it
          if (perm.fullEdit && data.dependencyIds !== undefined) {
            return (
              data.dependencyIds.includes(d.dependsOn.id) &&
              d.dependsOn.status !== "DONE"
            );
          }
          return d.dependsOn.status !== "DONE";
        })
        .map((d) => d.dependsOn.taskKey);
      const canOverrideBlockers =
        Boolean(data.forceBlockedOverride) &&
        (user.role === "ADMIN" ||
          user.role === "MANAGER" ||
          isProjectManagerOrLead);
      const transitionError = validateTaskStatusTransition({
        currentStatus: existing.status,
        nextStatus: data.status,
        isSubtask: Boolean(existing.parentId),
        totalSubtasks: existing._count.subtasks,
        incompleteSubtasks,
        canMarkComplete:
          canUserMarkTaskComplete(user) || isProjectManagerOrLead,
        hasAssignee: Boolean(effectiveAssigneeId),
        incompleteBlockers: canOverrideBlockers ? [] : incompleteBlockers,
      });
      if (transitionError) {
        return { error: transitionError };
      }

      updateData.status = data.status;
      updateData.completedAt = data.status === "DONE" ? new Date() : null;
      updateData.completedById = data.status === "DONE" ? user.id : null;
      if (data.status === "DONE") {
        updateData.progress = 100;
        // Audit flag: if a non-QA, non-Admin Project Manager / Manager marks a parent ticket Done without QA verification
        const isActorQa = isQaOrTester(user.designation, user.departmentName);
        if (!existing.parentId && user.role !== "ADMIN" && !isActorQa) {
          const actorRoleLabel = isProjectManagerOrLead
            ? "Project Manager"
            : user.role === "MANAGER"
            ? "Manager"
            : "Assignee";
          updateData.qaBypassed = true;
          updateData.qaBypassedAt = new Date();
          updateData.qaBypassedById = user.id;
          updateData.qaBypassReason =
            existing.assigneeId === user.id
              ? `Self-closed by ${actorRoleLabel} without QA / Testing review`
              : `Marked Done by ${actorRoleLabel} without QA / Testing verification`;
        } else if (!existing.parentId) {
          updateData.qaBypassed = false;
          updateData.qaBypassedAt = null;
          updateData.qaBypassedById = null;
          updateData.qaBypassReason = null;
        }
      } else {
        // Reopened or moved out of DONE — clear any QA bypass flag
        if (!existing.parentId && existing.qaBypassed) {
          updateData.qaBypassed = false;
          updateData.qaBypassedAt = null;
          updateData.qaBypassedById = null;
          updateData.qaBypassReason = null;
        }
        if (existing._count.subtasks === 0) {
          updateData.progress =
            data.status === "IN_REVIEW"
              ? 75
              : data.status === "IN_PROGRESS"
              ? 40
              : 0;
        } else {
          updateData.progress = Math.min(existing.progress, 90);
        }
      }
    }

    if (perm.fullEdit) {
      if (data.title !== undefined) updateData.title = data.title.trim();
      if (data.description !== undefined)
        updateData.description = data.description?.trim() || null;
      if (data.priority !== undefined) {
        if (
          data.priority === "MAYDAY" &&
          existing.priority !== "MAYDAY" &&
          user.role !== "ADMIN" &&
          user.role !== "MANAGER" &&
          !isProjectManagerOrLead
        ) {
          return {
            error:
              "Only Admins, Managers, or the Project Lead can set MAYDAY priority.",
          };
        }
        updateData.priority = data.priority;
        if (
          data.priority === "MAYDAY" &&
          data.dueDate === undefined &&
          !existing.dueDate
        ) {
          updateData.dueDate = new Date();
        }
      }
      if (data.assigneeId !== undefined)
        updateData.assigneeId = data.assigneeId || null;
      if (data.startDate !== undefined)
        updateData.startDate = data.startDate ? new Date(data.startDate) : null;
      if (data.dueDate !== undefined)
        updateData.dueDate = data.dueDate ? new Date(data.dueDate) : null;
      if (data.position !== undefined) updateData.position = data.position;
    }

    // Any authorized participant on the ticket can set or clear their reminder
    if (data.reminderAt !== undefined) {
      updateData.reminderAt = data.reminderAt
        ? new Date(data.reminderAt)
        : null;
      updateData.reminderSentAt = null;
    }

    if (
      perm.fullEdit &&
      data.assigneeId &&
      data.assigneeId !== existing.assigneeId
    ) {
      const proj = await prisma.project.findUnique({
        where: { id: existing.projectId },
        select: {
          managerId: true,
          members: { select: { userId: true } },
        },
      });
      if (proj) {
        const projectMemberSet = new Set([
          proj.managerId,
          ...proj.members.map((m) => m.userId),
        ]);
        if (!projectMemberSet.has(data.assigneeId)) {
          return {
            error: "Only members of this project can be assigned to its tasks.",
          };
        }
      }
    }

    const updated = await prisma.task.update({
      where: { id: data.id },
      data: updateData,
    });

    if (perm.fullEdit && data.collaboratorIds !== undefined) {
      const cleanIds = Array.from(
        new Set(data.collaboratorIds.filter((id) => id && id !== updated.assigneeId))
      );
      if (cleanIds.length > 0) {
        const proj = await prisma.project.findUnique({
          where: { id: existing.projectId },
          select: {
            managerId: true,
            members: { select: { userId: true } },
          },
        });
        if (proj) {
          const projectMemberSet = new Set([
            proj.managerId,
            ...proj.members.map((m) => m.userId),
          ]);
          const invalidCollaborator = cleanIds.find(
            (id) => !projectMemberSet.has(id)
          );
          if (invalidCollaborator) {
            return {
              error:
                "Only members of this project can be added as collaborators.",
            };
          }
        }
      }
      await prisma.taskAssignee.deleteMany({ where: { taskId: data.id } });
      if (cleanIds.length > 0) {
        await prisma.taskAssignee.createMany({
          data: cleanIds.map((userId) => ({ taskId: data.id, userId })),
          skipDuplicates: true,
        });
      }
    }

    if (perm.fullEdit && data.tagIds !== undefined) {
      await prisma.taskTag.deleteMany({ where: { taskId: data.id } });
      const uniqueTags = Array.from(new Set(data.tagIds));
      if (uniqueTags.length > 0) {
        await prisma.taskTag.createMany({
          data: uniqueTags.map((tagId) => ({ taskId: data.id, tagId })),
          skipDuplicates: true,
        });
      }
    }

    if (perm.fullEdit && data.dependencyIds !== undefined) {
      await prisma.taskDependency.deleteMany({ where: { taskId: data.id } });
      const uniqueDeps = Array.from(
        new Set(data.dependencyIds.filter((depId) => depId !== data.id))
      );
      if (uniqueDeps.length > 0) {
        await prisma.taskDependency.createMany({
          data: uniqueDeps.map((dependsOnId) => ({
            taskId: data.id,
            dependsOnId,
          })),
          skipDuplicates: true,
        });
      }
    }

    if (data.status !== undefined && existing._count.subtasks > 0) {
      await recalculateParentProgress(data.id);
    }

    if (existing.parentId) {
      const parentProgress = await recalculateParentProgress(existing.parentId);

      // Spec Rule 6: When all subtasks reach DONE (100%), notify Project Manager & Parent Assignee
      // without automatically closing the parent ticket.
      if (
        data.status === "DONE" &&
        existing.status !== "DONE" &&
        parentProgress &&
        parentProgress.totalCount > 0 &&
        parentProgress.progress === 100
      ) {
        const parentTask = await prisma.task.findUnique({
          where: { id: existing.parentId },
          select: {
            id: true,
            taskKey: true,
            title: true,
            status: true,
            assigneeId: true,
            project: {
              select: {
                managerId: true,
                members: {
                  where: { role: "LEAD" },
                  select: { userId: true },
                },
              },
            },
          },
        });

        if (parentTask && parentTask.status !== "DONE") {
          const notifyIds = new Set<string>();
          if (parentTask.project.managerId)
            notifyIds.add(parentTask.project.managerId);
          if (parentTask.assigneeId) notifyIds.add(parentTask.assigneeId);
          for (const lead of parentTask.project.members) {
            notifyIds.add(lead.userId);
          }

          for (const recipientId of notifyIds) {
            if (recipientId !== user.id) {
              await createNotification({
                userId: recipientId,
                actorId: user.id,
                type: "TASK_UPDATED",
                title: `All subtasks complete: ${parentTask.taskKey}`,
                message: `All ${parentProgress.totalCount}/${parentProgress.totalCount} subtasks on "${parentTask.title}" are Done (100%). Ready for final review and closure.`,
                link: `/tasks?taskId=${parentTask.id}`,
                taskId: parentTask.id,
              });
            }
          }
        }
      }
    }

    // Activity & Notifications
    if (data.status && data.status !== existing.status) {
      const labelMap: Record<TaskStatus, string> = {
        TODO: "To Do",
        IN_PROGRESS: "In Progress",
        IN_REVIEW: "In Review",
        DONE: "Done",
      };
      await createActivityLog({
        action: "STATUS_CHANGED",
        entityType: "TASK",
        entityId: updated.id,
        description: `moved ${updated.taskKey} (${updated.title}) to ${labelMap[data.status]}`,
        actorId: user.id,
        projectId: updated.projectId,
        taskId: updated.parentId || updated.id,
      });

      const notifyUserId =
        updated.assigneeId && updated.assigneeId !== user.id
          ? updated.assigneeId
          : updated.creatorId;
      if (notifyUserId && notifyUserId !== user.id) {
        await createNotification({
          userId: notifyUserId,
          actorId: user.id,
          type: "TASK_UPDATED",
          title: `${updated.taskKey} moved to ${labelMap[data.status]}`,
          message: `${user.name} updated "${updated.title}" to ${labelMap[data.status]}.`,
          link: `/tasks?taskId=${updated.parentId || updated.id}`,
          taskId: updated.id,
        });
      }

      // Notify all task watchers about status updates
      const watchers = await prisma.taskWatcher.findMany({
        where: { taskId: updated.id },
        select: { userId: true },
      });
      for (const w of watchers) {
        if (w.userId !== user.id && w.userId !== notifyUserId) {
          await createNotification({
            userId: w.userId,
            actorId: user.id,
            type: "TASK_UPDATED",
            title: `${updated.taskKey} moved to ${labelMap[data.status]}`,
            message: `${user.name} updated "${updated.title}" to ${labelMap[data.status]}.`,
            link: `/tasks?taskId=${updated.parentId || updated.id}`,
            taskId: updated.id,
          });
        }
      }

      // Notify all active Admins whenever a ticket is flagged as forcefully marked Done without QA
      if (updateData.qaBypassed === true) {
        await createActivityLog({
          action: "QA_BYPASS_FLAGGED",
          entityType: "TASK",
          entityId: updated.id,
          description: `forcefully marked ${updated.taskKey} (${updated.title}) Done without QA / Testing verification`,
          actorId: user.id,
          projectId: updated.projectId,
          taskId: updated.id,
        });

        const admins = await prisma.user.findMany({
          where: { role: "ADMIN", status: "ACTIVE", id: { not: user.id } },
          select: { id: true },
        });

        for (const admin of admins) {
          await createNotification({
            userId: admin.id,
            actorId: user.id,
            type: "TASK_UPDATED",
            title: `QA Bypass Flag: ${updated.taskKey}`,
            message: `${user.name} forcefully marked "${updated.title}" Done without QA / Testing review.`,
            link: `/tasks?taskId=${updated.id}`,
            taskId: updated.id,
          });
        }
      }
    }

    if (
      perm.fullEdit &&
      data.assigneeId &&
      data.assigneeId !== existing.assigneeId
    ) {
      await createActivityLog({
        action: "ASSIGNEE_CHANGED",
        entityType: "TASK",
        entityId: updated.id,
        description: `reassigned ${updated.taskKey}: ${updated.title}`,
        actorId: user.id,
        projectId: updated.projectId,
        taskId: updated.parentId || updated.id,
      });

      await createNotification({
        userId: data.assigneeId,
        actorId: user.id,
        type: "TASK_ASSIGNED",
        title: `Assigned: ${updated.taskKey}`,
        message: `${user.name} assigned you to "${updated.title}".`,
        link: `/tasks?taskId=${updated.parentId || updated.id}`,
        taskId: updated.id,
      });
    }

    await invalidateWorkspaceCache();
    emitTaskRealtimeEvent({
      action: "updated",
      projectId: updated.projectId,
      taskId: updated.id,
      parentId: updated.parentId,
      actorId: user.id,
      patch: {
        status: updated.status,
        position: updated.position,
        priority: updated.priority,
        progress: updated.progress,
        title: updated.title,
        assigneeId: updated.assigneeId,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
    revalidatePath("/tasks");
    revalidatePath("/my-tasks");
    revalidatePath("/dashboard");
    revalidatePath("/calendar");
    revalidatePath(`/projects/${updated.projectId}`);
    return { success: true };
  } catch (err) {
    return { error: formatTaskActionError(err, "Failed to update task. Please try again.") };
  }
}

export async function moveTaskKanbanAction(
  taskId: string,
  newStatus: TaskStatus,
  newPosition: number,
  forceBlockedOverride = false
) {
  return updateTaskAction({
    id: taskId,
    status: newStatus,
    position: newPosition,
    forceBlockedOverride,
  });
}

export async function deleteTaskAction(taskId: string) {
  try {
    const user = await requireAuth();
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: {
        id: true,
        taskKey: true,
        title: true,
        status: true,
        projectId: true,
        parentId: true,
        creatorId: true,
        project: {
          select: {
            managerId: true,
            members: { where: { userId: user.id }, select: { role: true } },
          },
        },
      },
    });
    if (!task) return { error: "Task not found." };

    const perm = await canEditTask(user, taskId);
    if (!perm.fullEdit && task.creatorId !== user.id) {
      return { error: "You do not have permission to delete this task." };
    }

    const isProjectManagerOrLead =
      task.project.managerId === user.id ||
      task.project.members.some((m) => m.role === "LEAD");

    // Spec Rule 8: Deleting a DONE subtask requires elevated permission (Admin, Manager, or Project Manager/Lead)
    if (
      task.parentId &&
      task.status === "DONE" &&
      user.role !== "ADMIN" &&
      user.role !== "MANAGER" &&
      !isProjectManagerOrLead
    ) {
      return {
        error: "Only Admins or Project Managers can delete a completed subtask.",
      };
    }

    await prisma.task.delete({ where: { id: taskId } });
    void deleteTaskFromElastic(taskId).catch(() => {});

    if (task.parentId) {
      await recalculateParentProgress(task.parentId);
    }

    await createActivityLog({
      action: "TASK_DELETED",
      entityType: "PROJECT",
      entityId: task.projectId,
      description: `deleted ${task.taskKey}: ${task.title}`,
      actorId: user.id,
      projectId: task.projectId,
    });

    await invalidateWorkspaceCache();
    emitTaskRealtimeEvent({
      action: "deleted",
      projectId: task.projectId,
      taskId: task.id,
      parentId: task.parentId,
      actorId: user.id,
    });
    revalidatePath("/tasks");
    revalidatePath("/my-tasks");
    revalidatePath("/dashboard");
    revalidatePath("/calendar");
    revalidatePath(`/projects/${task.projectId}`);
    return { success: true };
  } catch {
    return { error: "Failed to delete task." };
  }
}

export async function addTaskCommentAction(values: unknown) {
  try {
    const user = await requireAuth();
    const parsed = commentCreateSchema.safeParse(values);
    if (!parsed.success) {
      return { error: parsed.error.errors[0]?.message || "Invalid comment" };
    }

    const task = await prisma.task.findUnique({
      where: { id: parsed.data.taskId },
      include: {
        collaborators: { select: { userId: true } },
        watchers: { select: { userId: true } },
      },
    });
    if (!task) return { error: "Task not found." };

    let resolvedParentId: string | null = null;
    let parentAuthorId: string | null = null;
    if (parsed.data.parentId) {
      const parentComment = await prisma.comment.findUnique({
        where: { id: parsed.data.parentId },
        select: { id: true, taskId: true, parentId: true, authorId: true },
      });
      if (!parentComment || parentComment.taskId !== task.id) {
        return { error: "Parent comment not found." };
      }
      // Keep threads clean at 1 level deep (replying to a reply attaches to root comment)
      resolvedParentId = parentComment.parentId || parentComment.id;
      parentAuthorId = parentComment.authorId;
    }

    const comment = await prisma.comment.create({
      data: {
        taskId: task.id,
        authorId: user.id,
        parentId: resolvedParentId,
        content: parsed.data.content.trim(),
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            designation: true,
            role: true,
          },
        },
      },
    });

    await createActivityLog({
      action: resolvedParentId ? "COMMENT_REPLIED" : "COMMENT_ADDED",
      entityType: "TASK",
      entityId: task.id,
      description: resolvedParentId
        ? `replied to a comment on ${task.taskKey}: ${task.title}`
        : `commented on ${task.taskKey}: ${task.title}`,
      actorId: user.id,
      projectId: task.projectId,
      taskId: task.parentId || task.id,
    });

    // Detect @mentions
    const mentionMatches = parsed.data.content.match(/@([A-Za-z][A-Za-z0-9._-]*)/g) || [];
    const mentionedUserIds = new Set<string>();

    if (mentionMatches.length > 0) {
      const allUsers = await prisma.user.findMany({
        where: { status: { not: "INACTIVE" } },
        select: { id: true, name: true, email: true },
      });

      for (const rawMention of mentionMatches) {
        const token = rawMention.slice(1).toLowerCase();
        const match = allUsers.find(
          (u) =>
            u.name.toLowerCase().startsWith(token) ||
            u.name.toLowerCase().replace(/\s+/g, "").includes(token) ||
            u.email.toLowerCase().startsWith(token)
        );
        if (match && match.id !== user.id) {
          mentionedUserIds.add(match.id);
        }
      }
    }

    const notificationPreview = parsed.data.content
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
      .replace(/\[gif:[^|\]]+\|([^\]]+)\]/g, "[GIF: $1]")
      .replace(/\[gif:[^\]]+\]/g, "[GIF]")
      .replace(/\[sticker:[^|\]]+\|([^\]]+)\]/g, "[Sticker: $1]")
      .replace(/\[sticker:([^\]]+)\]/g, "[Sticker: $1]")
      .slice(0, 140);

    for (const mentionedId of mentionedUserIds) {
      await createNotification({
        userId: mentionedId,
        actorId: user.id,
        type: "MENTION",
        title: `${user.name} mentioned you in ${task.taskKey}`,
        message: notificationPreview,
        link: `/tasks?taskId=${task.parentId || task.id}`,
        taskId: task.id,
      });
    }

    // Notify assignee, creator, collaborators, parent comment author, and all task watchers
    const participants = new Set<string>();
    if (task.assigneeId) participants.add(task.assigneeId);
    if (task.creatorId) participants.add(task.creatorId);
    if (parentAuthorId) participants.add(parentAuthorId);
    for (const c of task.collaborators) participants.add(c.userId);
    for (const w of task.watchers) participants.add(w.userId);

    for (const participantId of participants) {
      if (participantId !== user.id && !mentionedUserIds.has(participantId)) {
        await createNotification({
          userId: participantId,
          actorId: user.id,
          type: "COMMENT_ADDED",
          title: resolvedParentId
            ? `New reply on ${task.taskKey}`
            : `New comment on ${task.taskKey}`,
          message: `${user.name}: ${notificationPreview.slice(0, 120)}`,
          link: `/tasks?taskId=${task.parentId || task.id}`,
          taskId: task.id,
        });
      }
    }

    emitTaskRealtimeEvent({
      action: "updated",
      projectId: task.projectId,
      taskId: task.id,
      parentId: task.parentId,
      actorId: user.id,
    });

    revalidatePath("/tasks");
    revalidatePath(`/projects/${task.projectId}`);
    return {
      success: true,
      comment: {
        ...comment,
        parentId: comment.parentId ?? null,
        editedAt: comment.editedAt?.toISOString() ?? null,
        createdAt: comment.createdAt.toISOString(),
      },
    };
  } catch {
    return { error: "Failed to post comment." };
  }
}

export async function updateTaskCommentAction(values: unknown) {
  try {
    const user = await requireAuth();
    const parsed = commentUpdateSchema.safeParse(values);
    if (!parsed.success) {
      return { error: parsed.error.errors[0]?.message || "Invalid comment" };
    }

    const existing = await prisma.comment.findUnique({
      where: { id: parsed.data.id },
      select: {
        id: true,
        authorId: true,
        taskId: true,
        task: { select: { projectId: true, taskKey: true, parentId: true } },
      },
    });
    if (!existing) return { error: "Comment not found." };
    if (existing.authorId !== user.id) {
      return { error: "You can only edit your own comments." };
    }

    const updated = await prisma.comment.update({
      where: { id: existing.id },
      data: {
        content: parsed.data.content.trim(),
        editedAt: new Date(),
      },
    });

    revalidatePath("/tasks");
    revalidatePath(`/projects/${existing.task.projectId}`);
    return {
      success: true,
      editedAt: updated.editedAt?.toISOString() ?? null,
    };
  } catch {
    return { error: "Failed to update comment." };
  }
}

export async function deleteTaskCommentAction(commentId: string) {
  try {
    const user = await requireAuth();
    const existing = await prisma.comment.findUnique({
      where: { id: commentId },
      select: {
        id: true,
        authorId: true,
        task: { select: { projectId: true } },
      },
    });
    if (!existing) return { error: "Comment not found." };
    if (existing.authorId !== user.id && user.role !== "ADMIN") {
      return { error: "You can only delete your own comments." };
    }

    await prisma.comment.delete({ where: { id: existing.id } });
    revalidatePath("/tasks");
    revalidatePath(`/projects/${existing.task.projectId}`);
    return { success: true };
  } catch {
    return { error: "Failed to delete comment." };
  }
}

export async function toggleCommentReactionAction(
  commentId: string,
  emoji: string
) {
  try {
    const user = await requireAuth();
    const cleanEmoji = emoji.trim();
    if (!cleanEmoji || cleanEmoji.length > 16) {
      return { error: "Invalid reaction emoji." };
    }

    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      select: {
        id: true,
        taskId: true,
        task: { select: { projectId: true } },
      },
    });
    if (!comment) return { error: "Comment not found." };

    const hasAccess = await canAccessProject(user, comment.task.projectId);
    if (!hasAccess) {
      return { error: "You do not have access to this task." };
    }

    const existing = await prisma.commentReaction.findUnique({
      where: {
        commentId_userId_emoji: {
          commentId,
          userId: user.id,
          emoji: cleanEmoji,
        },
      },
      select: { id: true },
    });

    let reacted = false;
    if (existing) {
      await prisma.commentReaction.delete({ where: { id: existing.id } });
      reacted = false;
    } else {
      await prisma.commentReaction.create({
        data: {
          commentId,
          userId: user.id,
          emoji: cleanEmoji,
        },
      });
      reacted = true;
    }

    return { success: true, reacted };
  } catch {
    return { error: "Failed to update reaction." };
  }
}

export async function toggleTaskWatchAction(taskId: string) {
  try {
    const user = await requireAuth();
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true, projectId: true },
    });
    if (!task) return { error: "Task not found." };

    const hasAccess = await canAccessProject(user, task.projectId);
    if (!hasAccess) {
      return { error: "You do not have access to this task." };
    }

    const existing = await prisma.taskWatcher.findUnique({
      where: { taskId_userId: { taskId, userId: user.id } },
      select: { id: true },
    });

    let watching = false;
    if (existing) {
      await prisma.taskWatcher.delete({ where: { id: existing.id } });
      watching = false;
    } else {
      await prisma.taskWatcher.create({
        data: { taskId, userId: user.id },
      });
      watching = true;
    }

    const watcherCount = await prisma.taskWatcher.count({ where: { taskId } });
    return { success: true, watching, watcherCount };
  } catch {
    return { error: "Failed to update watch status." };
  }
}

export async function deleteAttachmentAction(attachmentId: string) {
  try {
    const user = await requireAuth();
    const attachment = await prisma.attachment.findUnique({
      where: { id: attachmentId },
      include: {
        task: {
          select: {
            id: true,
            projectId: true,
            assigneeId: true,
            parent: { select: { assigneeId: true } },
            project: {
              select: {
                managerId: true,
                members: {
                  where: { userId: user.id },
                  select: { role: true },
                },
              },
            },
          },
        },
      },
    });
    if (!attachment) return { error: "Attachment not found." };

    const isAdmin = user.role === "ADMIN";
    const isProjectManager =
      attachment.task.project.managerId === user.id ||
      (user.role === "MANAGER" && attachment.task.project.members.length > 0) ||
      attachment.task.project.members.some((m) => m.role === "LEAD");
    const isAssignedEmployee = attachment.task.assigneeId === user.id;
    const isParentAssignee = attachment.task.parent?.assigneeId === user.id;
    const isUploader = attachment.uploadedById === user.id;

    if (
      !isAdmin &&
      !isProjectManager &&
      !isAssignedEmployee &&
      !isParentAssignee &&
      !isUploader
    ) {
      return {
        error:
          "Only the uploader, assigned employee, Project Manager, or Admin can delete this attachment.",
      };
    }

    await prisma.attachment.delete({ where: { id: attachmentId } });

    try {
      const fullPath = path.join(process.cwd(), attachment.storagePath);
      await unlink(fullPath);
    } catch {
      // Ignore if file already missing on disk
    }

    await invalidateWorkspaceCache();
    emitTaskRealtimeEvent({
      action: "updated",
      projectId: attachment.task.projectId,
      taskId: attachment.task.id,
      actorId: user.id,
    });
    revalidatePath("/tasks");
    revalidatePath(`/projects/${attachment.task.projectId}`);
    return { success: true };
  } catch {
    return { error: "Failed to delete attachment." };
  }
}

export async function addTaskLinkAction(input: {
  taskId: string;
  url: string;
  title?: string;
}) {
  try {
    const user = await requireAuth();
    const taskId = (input.taskId || "").trim();
    if (!taskId) return { error: "Task ID is required." };

    const normalized = normalizeTaskLinkUrl(input.url || "");
    if ("error" in normalized) {
      return { error: normalized.error };
    }

    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: {
        id: true,
        taskKey: true,
        title: true,
        projectId: true,
        parentId: true,
        assigneeId: true,
        creatorId: true,
        parent: { select: { assigneeId: true } },
        collaborators: { select: { userId: true } },
        project: {
          select: {
            managerId: true,
            members: {
              where: { userId: user.id },
              select: { role: true },
            },
          },
        },
      },
    });
    if (!task) return { error: "Task not found." };

    const hasProjectAccess = await canAccessProject(user, task.projectId);
    const hasTaskAccess =
      hasProjectAccess ||
      task.assigneeId === user.id ||
      task.creatorId === user.id ||
      task.collaborators.some((c) => c.userId === user.id);

    if (!hasTaskAccess) {
      return { error: "You do not have access to this task." };
    }

    const isAdmin = user.role === "ADMIN";
    const isProjectManager =
      task.project.managerId === user.id ||
      (user.role === "MANAGER" && task.project.members.length > 0) ||
      task.project.members.some((m) => m.role === "LEAD");

    if (
      task.parentId !== null &&
      task.assigneeId !== null &&
      task.assigneeId !== user.id
    ) {
      const canManageSubtask =
        isAdmin ||
        isProjectManager ||
        task.parent?.assigneeId === user.id ||
        task.creatorId === user.id;
      if (!canManageSubtask) {
        return { error: "You can only add links to subtasks assigned to you." };
      }
    }

    const cleanTitle =
      (input.title || "").trim().slice(0, 200) ||
      deriveDefaultLinkTitle(normalized.url);

    const created = await prisma.taskLink.create({
      data: {
        title: cleanTitle,
        url: normalized.url,
        taskId: task.id,
        addedById: user.id,
      },
      include: {
        addedBy: { select: userSelect },
      },
    });

    await createActivityLog({
      action: "LINK_ADDED",
      entityType: "TASK",
      entityId: task.id,
      description: `added link "${cleanTitle}" to ${task.taskKey}`,
      actorId: user.id,
      projectId: task.projectId,
      taskId: task.parentId || task.id,
    });

    await invalidateWorkspaceCache();
    emitTaskRealtimeEvent({
      action: "updated",
      projectId: task.projectId,
      taskId: task.id,
      parentId: task.parentId,
      actorId: user.id,
    });
    revalidatePath("/tasks");
    revalidatePath(`/projects/${task.projectId}`);

    return {
      success: true,
      data: {
        id: created.id,
        title: created.title,
        url: created.url,
        createdAt: created.createdAt.toISOString(),
        addedBy: created.addedBy,
      },
    };
  } catch {
    return { error: "Failed to add link." };
  }
}

export async function deleteTaskLinkAction(linkId: string) {
  try {
    const user = await requireAuth();
    const link = await prisma.taskLink.findUnique({
      where: { id: linkId },
      include: {
        task: {
          select: {
            id: true,
            projectId: true,
            assigneeId: true,
            parent: { select: { assigneeId: true } },
            project: {
              select: {
                managerId: true,
                members: {
                  where: { userId: user.id },
                  select: { role: true },
                },
              },
            },
          },
        },
      },
    });
    if (!link) return { error: "Link not found." };

    const isAdmin = user.role === "ADMIN";
    const isProjectManager =
      link.task.project.managerId === user.id ||
      (user.role === "MANAGER" && link.task.project.members.length > 0) ||
      link.task.project.members.some((m) => m.role === "LEAD");
    const isAssignedEmployee = link.task.assigneeId === user.id;
    const isParentAssignee = link.task.parent?.assigneeId === user.id;
    const isCreator = link.addedById === user.id;

    if (
      !isAdmin &&
      !isProjectManager &&
      !isAssignedEmployee &&
      !isParentAssignee &&
      !isCreator
    ) {
      return {
        error:
          "Only the link creator, assigned employee, Project Manager, or Admin can remove this link.",
      };
    }

    await prisma.taskLink.delete({ where: { id: linkId } });

    await invalidateWorkspaceCache();
    emitTaskRealtimeEvent({
      action: "updated",
      projectId: link.task.projectId,
      taskId: link.task.id,
      actorId: user.id,
    });
    revalidatePath("/tasks");
    revalidatePath(`/projects/${link.task.projectId}`);
    return { success: true };
  } catch {
    return { error: "Failed to remove link." };
  }
}

export async function resolveQaBypassFlagAction(
  taskId: string,
  resolution: "APPROVE" | "REOPEN_FOR_QA"
) {
  try {
    const user = await requireAuth();
    if (user.role !== "ADMIN") {
      return { error: "Only Admins can resolve QA bypass audit flags." };
    }

    const existing = await prisma.task.findUnique({
      where: { id: taskId },
      select: {
        id: true,
        taskKey: true,
        title: true,
        projectId: true,
        assigneeId: true,
        qaBypassedById: true,
        _count: { select: { subtasks: true } },
      },
    });
    if (!existing) return { error: "Task not found." };

    if (resolution === "APPROVE") {
      await prisma.task.update({
        where: { id: taskId },
        data: {
          qaBypassed: false,
          qaBypassedAt: null,
          qaBypassedById: null,
          qaBypassReason: null,
        },
      });

      await createActivityLog({
        action: "QA_BYPASS_APPROVED",
        entityType: "TASK",
        entityId: existing.id,
        description: `reviewed and approved QA bypass flag on ${existing.taskKey}`,
        actorId: user.id,
        projectId: existing.projectId,
        taskId: existing.id,
      });
    } else {
      await prisma.task.update({
        where: { id: taskId },
        data: {
          status: "IN_REVIEW",
          completedAt: null,
          completedById: null,
          progress: existing._count.subtasks > 0 ? 90 : 75,
          qaBypassed: false,
          qaBypassedAt: null,
          qaBypassedById: null,
          qaBypassReason: null,
        },
      });

      await createActivityLog({
        action: "QA_BYPASS_REOPENED",
        entityType: "TASK",
        entityId: existing.id,
        description: `reopened ${existing.taskKey} back to In Review / QA for proper verification`,
        actorId: user.id,
        projectId: existing.projectId,
        taskId: existing.id,
      });

      const notifyTarget = existing.qaBypassedById || existing.assigneeId;
      if (notifyTarget && notifyTarget !== user.id) {
        await createNotification({
          userId: notifyTarget,
          actorId: user.id,
          type: "TASK_UPDATED",
          title: `Returned to QA: ${existing.taskKey}`,
          message: `${user.name} moved "${existing.title}" back to In Review / QA for proper testing verification.`,
          link: `/tasks?taskId=${existing.id}`,
          taskId: existing.id,
        });
      }
    }

    await invalidateWorkspaceCache();
    emitTaskRealtimeEvent({
      action: "updated",
      projectId: existing.projectId,
      taskId: existing.id,
      actorId: user.id,
    });
    revalidatePath("/tasks");
    revalidatePath("/dashboard");
    revalidatePath(`/projects/${existing.projectId}`);
    return { success: true };
  } catch (err) {
    return {
      error: formatTaskActionError(
        err,
        "Failed to resolve QA bypass flag."
      ),
    };
  }
}

export async function createSubtasksPerMemberAction(values: {
  parentTaskId: string;
  title?: string;
  assigneeIds: string[];
  priority?: Priority;
  dueDate?: string | null;
}) {
  try {
    const user = await requireAuth();
    const uniqueAssigneeIds = Array.from(
      new Set((values.assigneeIds || []).filter((id) => typeof id === "string" && id.trim().length > 0))
    );
    if (uniqueAssigneeIds.length === 0) {
      return { error: "Select at least one member to create individual subtasks." };
    }

    const parent = await prisma.task.findUnique({
      where: { id: values.parentTaskId },
      select: {
        id: true,
        taskKey: true,
        title: true,
        projectId: true,
        parentId: true,
        priority: true,
        startDate: true,
        dueDate: true,
        project: {
          select: {
            status: true,
            managerId: true,
            name: true,
            color: true,
            members: { select: { userId: true, role: true } },
          },
        },
      },
    });

    if (!parent) {
      return { error: "Parent ticket not found." };
    }
    if (parent.parentId) {
      return {
        error:
          "Nested subtasks are not allowed. Subtasks can only belong to a parent ticket.",
      };
    }
    if (parent.project.status === "ARCHIVED") {
      return { error: "Cannot add subtasks to a ticket in an archived project." };
    }

    const allowed = await canCreateTaskInProject(
      user,
      parent.projectId,
      parent.id
    );
    if (!allowed) {
      return {
        error: "You can only create subtasks on tasks assigned to you.",
      };
    }

    const projectMemberSet = new Set([
      parent.project.managerId,
      ...parent.project.members.map((m) => m.userId),
    ]);
    if (uniqueAssigneeIds.some((id) => !projectMemberSet.has(id))) {
      return {
        error: "Only members of this project can be assigned to its subtasks.",
      };
    }

    const isProjectLead =
      parent.project.managerId === user.id ||
      parent.project.members.some(
        (m) => m.userId === user.id && m.role === "LEAD"
      );
    const canSetMayday =
      user.role === "ADMIN" || user.role === "MANAGER" || isProjectLead;

    let subtaskPriority: Priority = values.priority ?? parent.priority;
    if (subtaskPriority === "MAYDAY" && !canSetMayday) {
      if (values.priority === "MAYDAY") {
        return {
          error:
            "Only Admins, Managers, or the Project Lead can set MAYDAY priority.",
        };
      }
      // Downgrade inherited MAYDAY when an assignee creates subtasks for collaborators
      subtaskPriority = "HIGH";
    }

    const baseTitle = (values.title?.trim() || parent.title).trim();
    if (baseTitle.length < 2) {
      return { error: "Title must be at least 2 characters." };
    }

    const [maxPos, memberRows] = await Promise.all([
      prisma.task.aggregate({
        where: { projectId: parent.projectId, status: "TODO", parentId: parent.id },
        _max: { position: true },
      }),
      prisma.user.findMany({
        where: { id: { in: uniqueAssigneeIds } },
        select: { id: true, name: true },
      }),
    ]);

    const memberMap = new Map(memberRows.map((m) => [m.id, m]));
    const orderedMembers = uniqueAssigneeIds
      .map((id) => memberMap.get(id))
      .filter((m): m is { id: string; name: string } => Boolean(m));

    if (orderedMembers.length === 0) {
      return { error: "No valid members found." };
    }

    const keys = await allocateSequentialTaskKeys(
      parent.projectId,
      orderedMembers.length
    );
    const basePos = (maxPos._max.position ?? -1) + 1;
    const dueDate =
      values.dueDate !== undefined
        ? values.dueDate
          ? new Date(values.dueDate)
          : null
        : parent.dueDate ?? (subtaskPriority === "MAYDAY" ? new Date() : null);

    const created = await prisma.$transaction(
      orderedMembers.map((member, idx) =>
        prisma.task.create({
          data: {
            taskKey: keys[idx]!,
            title: formatPerMemberSubtaskTitle(baseTitle, member.name),
            projectId: parent.projectId,
            parentId: parent.id,
            status: "TODO",
            priority: subtaskPriority,
            position: basePos + idx,
            progress: 0,
            startDate: parent.startDate,
            dueDate,
            assigneeId: member.id,
            creatorId: user.id,
          },
        })
      )
    );

    await invalidateWorkspaceCache();

    void Promise.all([
      ...created.map((sub) =>
        indexTaskToElastic({
          id: sub.id,
          taskKey: sub.taskKey,
          title: sub.title,
          description: sub.description,
          status: sub.status,
          priority: sub.priority,
          projectId: sub.projectId,
          projectName: parent.project.name,
          projectColor: parent.project.color,
          updatedAt: sub.updatedAt.toISOString(),
        })
      ),
      recalculateParentProgress(parent.id),
      createActivityLog({
        action: "SUBTASK_ADDED",
        entityType: "TASK",
        entityId: parent.id,
        description: `added ${created.length} individual subtasks on ${parent.taskKey}`,
        actorId: user.id,
        projectId: parent.projectId,
        taskId: parent.id,
      }),
      ...created.map((sub) =>
        sub.assigneeId
          ? createNotification({
              userId: sub.assigneeId,
              actorId: user.id,
              type: "TASK_ASSIGNED",
              title: `Assigned: ${sub.taskKey}`,
              message: `${user.name} assigned you to "${sub.title}".`,
              link: `/tasks?taskId=${parent.id}`,
              taskId: sub.id,
            })
          : Promise.resolve()
      ),
    ]).catch(() => {});

    emitTaskRealtimeEvent({
      action: "updated",
      projectId: parent.projectId,
      taskId: parent.id,
      actorId: user.id,
    });

    revalidatePath("/tasks");
    revalidatePath("/my-tasks");
    revalidatePath("/dashboard");
    revalidatePath("/calendar");
    revalidatePath(`/projects/${parent.projectId}`);

    return { success: true, count: created.length };
  } catch (err) {
    return {
      error: formatTaskActionError(
        err,
        "Failed to create individual subtasks."
      ),
    };
  }
}

export async function duplicateSubtaskAction(subtaskId: string) {
  try {
    const user = await requireAuth();
    if (!subtaskId || typeof subtaskId !== "string") {
      return { error: "Invalid subtask." };
    }

    const source = await prisma.task.findUnique({
      where: { id: subtaskId },
      select: {
        id: true,
        taskKey: true,
        title: true,
        description: true,
        projectId: true,
        parentId: true,
        priority: true,
        startDate: true,
        dueDate: true,
        assigneeId: true,
        parent: {
          select: {
            id: true,
            taskKey: true,
            assigneeId: true,
          },
        },
        project: {
          select: {
            status: true,
            managerId: true,
            name: true,
            color: true,
            members: { select: { userId: true, role: true } },
          },
        },
        tags: { select: { tagId: true } },
        links: { select: { title: true, url: true } },
      },
    });

    if (!source || !source.parentId || !source.parent) {
      return { error: "Subtask not found." };
    }
    if (source.project.status === "ARCHIVED") {
      return { error: "Cannot duplicate a subtask in an archived project." };
    }

    const allowed = await canCreateTaskInProject(
      user,
      source.projectId,
      source.parentId
    );
    if (!allowed) {
      return {
        error: "You don't have permission to duplicate subtasks on this ticket.",
      };
    }

    const isProjectLead =
      source.project.managerId === user.id ||
      source.project.members.some(
        (m) => m.userId === user.id && m.role === "LEAD"
      );
    const canSetMayday =
      user.role === "ADMIN" || user.role === "MANAGER" || isProjectLead;

    const priority: Priority =
      source.priority === "MAYDAY" && !canSetMayday ? "HIGH" : source.priority;

    const projectMemberSet = new Set([
      source.project.managerId,
      ...source.project.members.map((m) => m.userId),
    ]);
    const effectiveAssigneeId =
      source.assigneeId && projectMemberSet.has(source.assigneeId)
        ? source.assigneeId
        : source.parent.assigneeId &&
          projectMemberSet.has(source.parent.assigneeId)
        ? source.parent.assigneeId
        : null;

    const [maxPos, keys] = await Promise.all([
      prisma.task.aggregate({
        where: {
          projectId: source.projectId,
          status: "TODO",
          parentId: source.parentId,
        },
        _max: { position: true },
      }),
      allocateSequentialTaskKeys(source.projectId, 1),
    ]);

    const nextKey = keys[0]!;
    const nextPos = (maxPos._max.position ?? -1) + 1;

    const created = await prisma.task.create({
      data: {
        taskKey: nextKey,
        title: source.title,
        description: source.description,
        projectId: source.projectId,
        parentId: source.parentId,
        status: "TODO",
        priority,
        position: nextPos,
        progress: 0,
        startDate: source.startDate,
        dueDate: source.dueDate,
        assigneeId: effectiveAssigneeId,
        creatorId: user.id,
        ...(source.tags.length > 0
          ? {
              tags: {
                create: source.tags.map((t) => ({ tagId: t.tagId })),
              },
            }
          : {}),
        ...(source.links.length > 0
          ? {
              links: {
                create: source.links.map((l) => ({
                  title: l.title,
                  url: l.url,
                  addedById: user.id,
                })),
              },
            }
          : {}),
      },
    });

    await invalidateWorkspaceCache();

    void Promise.all([
      indexTaskToElastic({
        id: created.id,
        taskKey: created.taskKey,
        title: created.title,
        description: created.description,
        status: created.status,
        priority: created.priority,
        projectId: created.projectId,
        projectName: source.project.name,
        projectColor: source.project.color,
        updatedAt: created.updatedAt.toISOString(),
      }),
      recalculateParentProgress(source.parentId),
      createActivityLog({
        action: "SUBTASK_ADDED",
        entityType: "TASK",
        entityId: source.parentId,
        description: `duplicated subtask ${source.taskKey} as ${created.taskKey} on ${source.parent.taskKey}`,
        actorId: user.id,
        projectId: source.projectId,
        taskId: source.parentId,
      }),
      created.assigneeId
        ? createNotification({
            userId: created.assigneeId,
            actorId: user.id,
            type: "TASK_ASSIGNED",
            title: `Assigned: ${created.taskKey}`,
            message: `${user.name} assigned you to "${created.title}".`,
            link: `/tasks?taskId=${source.parentId}`,
            taskId: created.id,
          })
        : Promise.resolve(),
    ]).catch(() => {});

    emitTaskRealtimeEvent({
      action: "updated",
      projectId: source.projectId,
      taskId: source.parentId,
      actorId: user.id,
    });

    revalidatePath("/tasks");
    revalidatePath("/my-tasks");
    revalidatePath("/dashboard");
    revalidatePath("/calendar");
    revalidatePath(`/projects/${source.projectId}`);

    return { success: true, taskId: created.id, taskKey: created.taskKey };
  } catch (err) {
    return {
      error: formatTaskActionError(err, "Failed to duplicate subtask."),
    };
  }
}

export async function markNotificationReadAction(notificationId: string) {
  try {
    const user = await requireAuth();
    await prisma.notification.updateMany({
      where: { id: notificationId, userId: user.id },
      data: { isRead: true },
    });
    const unreadCount = await prisma.notification.count({
      where: { userId: user.id, isRead: false },
    });
    emitNotificationSync({
      userId: user.id,
      unreadCount,
      readId: notificationId,
    });
    revalidatePath("/inbox");
    return { success: true, unreadCount };
  } catch {
    return { error: "Failed to update notification." };
  }
}

export async function markAllNotificationsReadAction() {
  try {
    const user = await requireAuth();
    await prisma.notification.updateMany({
      where: { userId: user.id, isRead: false },
      data: { isRead: true },
    });
    emitNotificationSync({
      userId: user.id,
      unreadCount: 0,
      markAll: true,
    });
    revalidatePath("/inbox");
    return { success: true, unreadCount: 0 };
  } catch {
    return { error: "Failed to mark notifications as read." };
  }
}
