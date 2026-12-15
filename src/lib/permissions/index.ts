import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { verifyAccessToken } from "@/lib/mobile/tokens";
import { SUPER_ADMIN_EMAIL } from "@/lib/auth/auth.config";
import { prisma } from "@/lib/prisma";
import { isQaOrTester } from "@/lib/utils";
import { emitLiveNotification } from "@/lib/notifications/emitter";
import { formatPopCultureNotification } from "@/lib/notifications/pop-culture";
import {
  sendNotificationWebhook,
  sendWebPushToUser,
} from "@/lib/notifications/web-push";
import type {
  NotificationType,
  Role,
  TaskStatus,
  UserStatus,
} from "@prisma/client";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  designation: string | null;
  avatarUrl: string | null;
  googleAvatarUrl?: string | null;
  departmentId: string | null;
  departmentName: string | null;
}

/**
 * Native mobile clients send `Authorization: Bearer <access token>` instead of
 * the NextAuth cookie. Returns the user id of a valid, unrevoked mobile
 * session; null when there is no Bearer header or it is invalid.
 * A request that carries a Bearer header is never also authenticated by
 * cookie, so a bad token cannot fall back to an ambient browser session.
 */
async function getBearerUserId(): Promise<
  { present: false } | { present: true; userId: string | null }
> {
  let authorization: string | null = null;
  try {
    authorization = (await headers()).get("authorization");
  } catch {
    // Outside a request scope (scripts, cron helpers): no Bearer auth.
    return { present: false };
  }
  if (!authorization || !/^Bearer\s+/i.test(authorization)) {
    return { present: false };
  }
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  const verified = token ? await verifyAccessToken(token) : null;
  return { present: true, userId: verified?.userId ?? null };
}

const AUTH_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  designation: true,
  avatarUrl: true,
  googleAvatarUrl: true,
  departmentId: true,
  department: { select: { name: true } },
} as const;

export const getAuthenticatedUser = cache(
  async (): Promise<SessionUser | null> => {
    const bearer = await getBearerUserId();
    if (bearer.present) {
      if (!bearer.userId) return null;
      const mobileUser = await prisma.user.findUnique({
        where: { id: bearer.userId },
        select: AUTH_USER_SELECT,
      });
      if (!mobileUser) return null;
      return {
        id: mobileUser.id,
        name: mobileUser.name,
        email: mobileUser.email,
        role: mobileUser.role,
        status: mobileUser.status,
        designation: mobileUser.designation,
        avatarUrl: mobileUser.avatarUrl,
        googleAvatarUrl: mobileUser.googleAvatarUrl,
        departmentId: mobileUser.departmentId,
        departmentName: mobileUser.department?.name ?? null,
      };
    }

    const session = await auth();
    const sessionId = session?.user?.id;
    const sessionEmail = session?.user?.email?.toLowerCase().trim();

    if (!sessionId && !sessionEmail) return null;

    const userSelect = AUTH_USER_SELECT;

    let dbUser = await prisma.user.findFirst({
      where: sessionId
        ? {
            OR: [
              { id: sessionId },
              ...(sessionEmail ? [{ email: sessionEmail }] : []),
            ],
          }
        : { email: sessionEmail },
      select: userSelect,
    });

    if (!dbUser && sessionEmail) {
      const isSuper = sessionEmail === SUPER_ADMIN_EMAIL;
      dbUser = await prisma.user.create({
        data: {
          name: session?.user?.name || sessionEmail.split("@")[0],
          email: sessionEmail,
          passwordHash: "",
          avatarUrl: session?.user?.avatarUrl || null,
          role: isSuper ? "ADMIN" : "EMPLOYEE",
          status: isSuper ? "ACTIVE" : "PENDING",
          designation: isSuper
            ? "Company Administrator"
            : "Awaiting Admin Approval",
        },
        select: userSelect,
      });
    }

    if (!dbUser) return null;

    if (
      dbUser.email.toLowerCase() === SUPER_ADMIN_EMAIL &&
      (dbUser.role !== "ADMIN" || dbUser.status !== "ACTIVE")
    ) {
      dbUser = await prisma.user.update({
        where: { id: dbUser.id },
        data: { role: "ADMIN", status: "ACTIVE" },
        select: userSelect,
      });
    }

    return {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role,
      status: dbUser.status,
      designation: dbUser.designation,
      avatarUrl: dbUser.avatarUrl,
      googleAvatarUrl: dbUser.googleAvatarUrl,
      departmentId: dbUser.departmentId,
      departmentName: dbUser.department?.name ?? null,
    };
  }
);

export const getCurrentUser = cache(
  async (): Promise<SessionUser | null> => {
    const user = await getAuthenticatedUser();
    if (!user || user.status !== "ACTIVE") {
      return null;
    }
    return user;
  }
);

export async function requireAuth(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

export async function requireRole(allowedRoles: Role[]): Promise<SessionUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    throw new Error("FORBIDDEN");
  }
  return user;
}

export async function canAccessProject(
  user: SessionUser,
  projectId: string
): Promise<boolean> {
  if (user.role === "ADMIN") return true;

  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      OR: [
        { managerId: user.id },
        { members: { some: { userId: user.id } } },
        {
          tasks: {
            some: {
              OR: [
                { assigneeId: user.id },
                { collaborators: { some: { userId: user.id } } },
              ],
            },
          },
        },
      ],
    },
    select: { id: true },
  });

  return !!project;
}

export async function canManageProject(
  user: SessionUser,
  projectId: string
): Promise<boolean> {
  if (user.role === "ADMIN") return true;

  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      OR: [
        { managerId: user.id },
        { members: { some: { userId: user.id, role: "LEAD" } } },
      ],
    },
    select: { id: true },
  });

  return !!project;
}

export async function canCreateTaskInProject(
  user: SessionUser,
  projectId: string,
  parentId?: string | null
): Promise<boolean> {
  if (user.role === "ADMIN") return true;
  if (await canManageProject(user, projectId)) return true;
  if (user.role === "MANAGER") {
    return canAccessProject(user, projectId);
  }
  // Employee can create subtasks on tasks assigned to them or where they collaborate
  if (parentId) {
    const parent = await prisma.task.findFirst({
      where: {
        id: parentId,
        projectId,
        OR: [
          { assigneeId: user.id },
          { collaborators: { some: { userId: user.id } } },
        ],
      },
      select: { id: true },
    });
    return !!parent;
  }
  return false;
}

export async function canEditTask(
  user: SessionUser,
  taskId: string
): Promise<{ allowed: boolean; fullEdit: boolean }> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      projectId: true,
      assigneeId: true,
      creatorId: true,
      parentId: true,
      parent: {
        select: {
          assigneeId: true,
          collaborators: { select: { userId: true } },
        },
      },
      collaborators: { select: { userId: true } },
      project: {
        select: {
          managerId: true,
          members: { where: { userId: user.id }, select: { role: true } },
        },
      },
    },
  });

  if (!task) return { allowed: false, fullEdit: false };
  if (user.role === "ADMIN") return { allowed: true, fullEdit: true };

  // Any user (including an Employee) assigned as Project Manager or Lead has full control strictly on THAT project
  const isProjectManagerOrLead =
    task.project.managerId === user.id ||
    task.project.members.some((m) => m.role === "LEAD");
  if (isProjectManagerOrLead) {
    return { allowed: true, fullEdit: true };
  }

  if (user.role === "MANAGER") {
    const isProjectMember = task.project.members.length > 0;
    return {
      allowed: isProjectMember,
      fullEdit: isProjectMember,
    };
  }

  const isDirectParticipant =
    task.assigneeId === user.id ||
    task.collaborators.some((c) => c.userId === user.id) ||
    task.creatorId === user.id;
  const isParentOwner = task.parent?.assigneeId === user.id;
  // Parent-ticket collaborators can act on unassigned subtasks, not on another teammate's assigned subtask
  const isParentCollaboratorOnUnassignedSubtask =
    task.parentId !== null &&
    !task.assigneeId &&
    Boolean(task.parent?.collaborators.some((c) => c.userId === user.id));

  const isAssigneeOrCollaborator =
    isDirectParticipant ||
    isParentOwner ||
    isParentCollaboratorOnUnassignedSubtask;

  const isProjectQa =
    isQaOrTester(user.designation, user.departmentName) &&
    task.project.members.length > 0;

  return {
    allowed: !!isAssigneeOrCollaborator || isProjectQa,
    fullEdit: task.parentId !== null && !!isAssigneeOrCollaborator,
  };
}

export const getAccessibleProjectIds = cache(
  async (user: SessionUser): Promise<string[] | null> => {
    if (user.role === "ADMIN") return null; // null means unrestricted

    const projects = await prisma.project.findMany({
      where: {
        OR: [
          { managerId: user.id },
          { members: { some: { userId: user.id } } },
          {
            tasks: {
              some: {
                OR: [
                  { assigneeId: user.id },
                  { collaborators: { some: { userId: user.id } } },
                ],
              },
            },
          },
        ],
      },
      select: { id: true },
    });

    return projects.map((p) => p.id);
  }
);

export async function generateNextTaskKey(projectId: string): Promise<string> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { code: true },
  });

  const prefix = project?.code || "TSK";
  const existing = await prisma.task.findMany({
    where: { projectId },
    select: { taskKey: true },
  });

  let maxNum = 0;
  for (const t of existing) {
    const match = t.taskKey.match(/-(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }

  return `${prefix}-${maxNum + 1}`;
}

export async function recalculateParentProgress(
  parentId: string | null | undefined
): Promise<{ progress: number; completedCount: number; totalCount: number } | null> {
  if (!parentId) return null;

  const subtasks = await prisma.task.findMany({
    where: { parentId },
    select: { status: true },
  });

  if (subtasks.length === 0) {
    await prisma.task.update({
      where: { id: parentId },
      data: { progress: 0 },
    });
    return { progress: 0, completedCount: 0, totalCount: 0 };
  }

  // Only DONE subtasks count toward parent completion percentage;
  // parent status is NEVER automatically changed when progress reaches 100%.
  const completedCount = subtasks.filter((s) => s.status === "DONE").length;
  const progress = Math.round((completedCount / subtasks.length) * 100);

  await prisma.task.update({
    where: { id: parentId },
    data: { progress },
  });

  return { progress, completedCount, totalCount: subtasks.length };
}

export async function createActivityLog(params: {
  action: string;
  entityType: "TASK" | "PROJECT" | "USER";
  entityId: string;
  description: string;
  actorId: string;
  projectId?: string | null;
  taskId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  return prisma.activityLog.create({
    data: {
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      description: params.description,
      actorId: params.actorId,
      projectId: params.projectId ?? null,
      taskId: params.taskId ?? null,
      metadata: params.metadata ? (params.metadata as object) : undefined,
    },
  });
}

export async function createNotification(params: {
  userId: string;
  actorId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
  taskId?: string | null;
}) {
  if (params.actorId && params.userId === params.actorId) {
    return null;
  }
  const formatted = formatPopCultureNotification({
    type: params.type,
    title: params.title,
    message: params.message,
  });
  const created = await prisma.notification.create({
    data: {
      userId: params.userId,
      actorId: params.actorId ?? null,
      type: params.type,
      title: formatted.title,
      message: formatted.message,
      link: params.link ?? null,
      taskId: params.taskId ?? null,
    },
  });

  const createdAtIso = created.createdAt.toISOString();

  // 1. Instant real-time SSE push for open / minimized browser tabs
  emitLiveNotification({
    id: created.id,
    userId: created.userId,
    type: created.type,
    title: created.title,
    message: created.message,
    link: created.link,
    isRead: created.isRead,
    createdAt: createdAtIso,
  });

  // 2. Non-blocking native Web Push (works even when browser tab is closed) + Outbound Webhook
  void Promise.all([
    sendWebPushToUser({
      userId: created.userId,
      id: created.id,
      title: created.title,
      body: created.message,
      link: created.link,
    }),
    sendNotificationWebhook({
      id: created.id,
      userId: created.userId,
      type: created.type,
      title: created.title,
      message: created.message,
      link: created.link,
      createdAt: createdAtIso,
    }),
  ]).catch(() => {});

  return created;
}

const deadlineSyncCache = new Map<string, number>();

export async function syncUpcomingDeadlineNotifications(userId: string) {
  const nowMs = Date.now();
  const lastSync = deadlineSyncCache.get(userId) || 0;
  if (nowMs - lastSync < 5 * 60 * 1000) {
    return;
  }
  deadlineSyncCache.set(userId, nowMs);

  const now = new Date();
  const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const upcomingTasks = await prisma.task.findMany({
    where: {
      status: { not: "DONE" },
      dueDate: {
        gte: now,
        lte: in48Hours,
      },
      OR: [
        { assigneeId: userId },
        { collaborators: { some: { userId } } },
      ],
    },
    select: {
      id: true,
      taskKey: true,
      title: true,
      dueDate: true,
      projectId: true,
    },
    take: 10,
  });

  if (upcomingTasks.length === 0) return;

  const existingNotifs = await prisma.notification.findMany({
    where: {
      userId,
      type: "DEADLINE_APPROACHING",
      taskId: { in: upcomingTasks.map((t) => t.id) },
      createdAt: { gte: last24Hours },
    },
    select: { taskId: true },
  });

  const existingTaskIds = new Set(existingNotifs.map((n) => n.taskId));

  const toCreate = upcomingTasks.filter((t) => !existingTaskIds.has(t.id));
  if (toCreate.length === 0) return;

  await prisma.notification.createMany({
    data: toCreate.map((task) => {
      const formatted = formatPopCultureNotification({
        type: "DEADLINE_APPROACHING",
        title: `Upcoming deadline: ${task.taskKey}`,
        message: `"${task.title}" is due soon. Review progress and update its status.`,
      });
      return {
        userId,
        type: "DEADLINE_APPROACHING",
        title: formatted.title,
        message: formatted.message,
        link: `/tasks?taskId=${task.id}`,
        taskId: task.id,
      };
    }),
  });
}
