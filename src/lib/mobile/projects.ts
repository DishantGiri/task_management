import { prisma } from "@/lib/prisma";
import {
  canAccessProject,
  canManageProject,
  type SessionUser,
} from "@/lib/permissions";

const USER = { id: true, name: true, avatarUrl: true, designation: true, role: true } as const;

/**
 * Project workspace for the mobile project screen. Access uses the same
 * canAccessProject rule as the website; `permissions.canManage` comes from
 * canManageProject so the app only shows controls the server will accept.
 */
export async function getProjectDetailForUser(user: SessionUser, projectId: string) {
  if (!(await canAccessProject(user, projectId))) {
    const exists = await prisma.project.count({ where: { id: projectId } });
    return exists ? ("forbidden" as const) : null;
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      manager: { select: USER },
      members: { include: { user: { select: USER } }, orderBy: { joinedAt: "asc" } },
      milestones: {
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
        include: { _count: { select: { tasks: true } } },
      },
      posts: {
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        take: 50,
        include: { author: { select: USER } },
      },
      customFields: { orderBy: { position: "asc" } },
    },
  });
  if (!project) return null;

  const statusCounts = await prisma.task.groupBy({
    by: ["status"],
    where: { projectId, parentId: null },
    _count: { _all: true },
  });
  const counts = { TODO: 0, IN_PROGRESS: 0, IN_REVIEW: 0, DONE: 0 } as Record<string, number>;
  for (const row of statusCounts) counts[row.status] = row._count._all;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return {
    ...project,
    taskCounts: { ...counts, total },
    progress: total === 0 ? 0 : Math.round((counts.DONE / total) * 100),
    permissions: { canManage: await canManageProject(user, projectId) },
  };
}
