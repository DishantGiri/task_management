"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { invalidateWorkspaceCache } from "@/lib/cache/redis";
import {
  deleteProjectFromElastic,
  indexProjectToElastic,
} from "@/lib/search/elasticsearch";
import {
  canAccessProject,
  canManageProject,
  createActivityLog,
  createNotification,
  requireAuth,
  requireRole,
} from "@/lib/permissions";
import { projectCreateSchema, projectUpdateSchema } from "@/lib/validations";
import type { Prisma, Priority, ProjectMemberRole } from "@prisma/client";

export async function createProjectAction(values: unknown) {
  try {
    const user = await requireRole(["ADMIN", "MANAGER"]);
    const parsed = projectCreateSchema.safeParse(values);
    if (!parsed.success) {
      return { error: parsed.error.errors[0]?.message || "Invalid project data" };
    }

    const existingCode = await prisma.project.findUnique({
      where: { code: parsed.data.code },
    });
    if (existingCode) {
      return { error: `Project code "${parsed.data.code}" is already in use.` };
    }

    const managerId =
      user.role === "ADMIN" ? parsed.data.managerId : user.id;

    const uniqueMemberIds = Array.from(
      new Set([...parsed.data.memberIds, managerId])
    );

    const project = await prisma.project.create({
      data: {
        name: parsed.data.name.trim(),
        code: parsed.data.code,
        description: parsed.data.description?.trim() || null,
        color: parsed.data.color,
        status: parsed.data.status,
        priority: parsed.data.priority,
        managerId,
        startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
        endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
        members: {
          create: uniqueMemberIds.map((uid) => ({
            userId: uid,
            role: uid === managerId ? "LEAD" : "MEMBER",
          })),
        },
      },
    });

    await createActivityLog({
      action: "PROJECT_CREATED",
      entityType: "PROJECT",
      entityId: project.id,
      description: `created project ${project.name} (${project.code})`,
      actorId: user.id,
      projectId: project.id,
    });

    for (const memberId of uniqueMemberIds) {
      await createNotification({
        userId: memberId,
        actorId: user.id,
        type: "PROJECT_ADDED",
        title: `Added to ${project.name}`,
        message: `${user.name} added you to project ${project.name} (${project.code}).`,
        link: `/projects/${project.id}`,
      });
    }

    await invalidateWorkspaceCache();
    void indexProjectToElastic({
      id: project.id,
      code: project.code,
      name: project.name,
      description: project.description,
      color: project.color,
      status: project.status,
    }).catch(() => {});
    revalidatePath("/projects");
    revalidatePath("/dashboard");
    return { success: true, id: project.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create project";
    if (message === "FORBIDDEN") return { error: "Only Admins and Managers can create projects." };
    return { error: message };
  }
}

export async function updateProjectAction(values: unknown) {
  try {
    const user = await requireAuth();
    const parsed = projectUpdateSchema.safeParse(values);
    if (!parsed.success) {
      return { error: parsed.error.errors[0]?.message || "Invalid project data" };
    }

    const allowed = await canManageProject(user, parsed.data.id);
    if (!allowed) {
      return { error: "You do not have permission to edit this project." };
    }

    const codeConflict = await prisma.project.findFirst({
      where: { code: parsed.data.code, id: { not: parsed.data.id } },
    });
    if (codeConflict) {
      return { error: `Project code "${parsed.data.code}" is already in use.` };
    }

    const existing = await prisma.project.findUnique({
      where: { id: parsed.data.id },
      select: { managerId: true },
    });
    if (!existing) return { error: "Project not found." };

    const managerId =
      user.role === "ADMIN" ? parsed.data.managerId : existing.managerId;

    await prisma.project.update({
      where: { id: parsed.data.id },
      data: {
        name: parsed.data.name.trim(),
        code: parsed.data.code,
        description: parsed.data.description?.trim() || null,
        color: parsed.data.color,
        status: parsed.data.status,
        priority: parsed.data.priority,
        managerId,
        startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
        endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
      },
    });

    // Sync project members and ensure manager is LEAD
    const uniqueMemberIds = Array.from(
      new Set([...(parsed.data.memberIds || []), managerId])
    );

    await prisma.projectMember.deleteMany({
      where: {
        projectId: parsed.data.id,
        userId: { notIn: uniqueMemberIds },
      },
    });

    await prisma.projectMember.createMany({
      data: uniqueMemberIds.map((uid) => ({
        projectId: parsed.data.id,
        userId: uid,
        role: uid === managerId ? ("LEAD" as const) : ("MEMBER" as const),
      })),
      skipDuplicates: true,
    });

    await prisma.projectMember.upsert({
      where: {
        projectId_userId: {
          projectId: parsed.data.id,
          userId: managerId,
        },
      },
      update: { role: "LEAD" },
      create: { projectId: parsed.data.id, userId: managerId, role: "LEAD" },
    });

    await createActivityLog({
      action: "PROJECT_UPDATED",
      entityType: "PROJECT",
      entityId: parsed.data.id,
      description: `updated project settings for ${parsed.data.name}`,
      actorId: user.id,
      projectId: parsed.data.id,
    });

    await invalidateWorkspaceCache();
    void indexProjectToElastic({
      id: parsed.data.id,
      code: parsed.data.code,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      color: parsed.data.color,
      status: parsed.data.status,
    }).catch(() => {});
    revalidatePath("/projects");
    revalidatePath(`/projects/${parsed.data.id}`);
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update project";
    return { error: message };
  }
}

export async function setProjectArchiveStatusAction(
  projectId: string,
  archive: boolean
) {
  try {
    const user = await requireAuth();
    const allowed = await canManageProject(user, projectId);
    if (!allowed) {
      return {
        error: "You do not have permission to archive or restore this project.",
      };
    }

    const existing = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        color: true,
        status: true,
      },
    });
    if (!existing) return { error: "Project not found." };

    if (archive && existing.status !== "COMPLETED") {
      return {
        error: "Only completed projects can be moved to Archive.",
      };
    }

    const nextStatus = archive ? "ARCHIVED" : "COMPLETED";

    await prisma.project.update({
      where: { id: projectId },
      data: { status: nextStatus },
    });

    await createActivityLog({
      action: archive ? "PROJECT_ARCHIVED" : "PROJECT_RESTORED",
      entityType: "PROJECT",
      entityId: existing.id,
      description: archive
        ? `archived completed project ${existing.name}`
        : `restored project ${existing.name} from archive`,
      actorId: user.id,
      projectId: existing.id,
    });

    await invalidateWorkspaceCache();
    void indexProjectToElastic({
      id: existing.id,
      code: existing.code,
      name: existing.name,
      description: existing.description,
      color: existing.color,
      status: nextStatus,
    }).catch(() => {});

    revalidatePath("/projects");
    revalidatePath(`/projects/${existing.id}`);
    revalidatePath("/dashboard");
    revalidatePath("/reports");
    return { success: true, status: nextStatus };
  } catch {
    return { error: "Failed to update project archive status." };
  }
}

export async function deleteProjectAction(projectId: string) {
  try {
    const user = await requireAuth();
    const allowed = await canManageProject(user, projectId);
    if (!allowed) {
      return { error: "You do not have permission to delete this project." };
    }

    await prisma.project.delete({ where: { id: projectId } });
    void deleteProjectFromElastic(projectId).catch(() => {});
    await invalidateWorkspaceCache();
    revalidatePath("/projects");
    revalidatePath("/dashboard");
    revalidatePath("/tasks");
    return { success: true };
  } catch {
    return { error: "Failed to delete project." };
  }
}

export async function addProjectMemberAction(
  projectId: string,
  userId: string,
  role: ProjectMemberRole = "MEMBER"
) {
  try {
    const actor = await requireAuth();
    const allowed = await canManageProject(actor, projectId);
    if (!allowed) {
      return { error: "You do not have permission to manage project members." };
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { name: true, code: true },
    });
    if (!project) return { error: "Project not found." };

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    if (!target) return { error: "Employee not found." };

    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId } },
      update: { role },
      create: { projectId, userId, role },
    });

    await createActivityLog({
      action: "MEMBER_ADDED",
      entityType: "PROJECT",
      entityId: projectId,
      description: `added ${target.name} to ${project.name}`,
      actorId: actor.id,
      projectId,
    });

    await createNotification({
      userId,
      actorId: actor.id,
      type: "PROJECT_ADDED",
      title: `Added to ${project.name}`,
      message: `${actor.name} added you to ${project.name} (${project.code}) as ${role.toLowerCase()}.`,
      link: `/projects/${projectId}`,
    });

    revalidatePath(`/projects/${projectId}`);
    await invalidateWorkspaceCache();
    revalidatePath("/projects");
    return { success: true };
  } catch {
    return { error: "Failed to add project member." };
  }
}

export async function removeProjectMemberAction(
  projectId: string,
  userId: string
) {
  try {
    const actor = await requireAuth();
    const allowed = await canManageProject(actor, projectId);
    if (!allowed) {
      return { error: "You do not have permission to manage project members." };
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { managerId: true, name: true },
    });
    if (!project) return { error: "Project not found." };
    if (project.managerId === userId) {
      return { error: "Cannot remove the project manager. Reassign manager first." };
    }

    await prisma.projectMember.delete({
      where: { projectId_userId: { projectId, userId } },
    });

    revalidatePath(`/projects/${projectId}`);
    await invalidateWorkspaceCache();
    revalidatePath("/projects");
    return { success: true };
  } catch {
    return { error: "Failed to remove project member." };
  }
}

export async function addProjectMembersBatchAction(
  projectId: string,
  userIds: string[],
  role: ProjectMemberRole = "MEMBER"
) {
  try {
    const actor = await requireAuth();
    const allowed = await canManageProject(actor, projectId);
    if (!allowed) {
      return { error: "You do not have permission to manage project members." };
    }

    const cleanIds = Array.from(new Set(userIds.filter(Boolean)));
    if (cleanIds.length === 0) {
      return { error: "Please select at least one employee." };
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { name: true, code: true },
    });
    if (!project) return { error: "Project not found." };

    await prisma.projectMember.createMany({
      data: cleanIds.map((userId) => ({
        projectId,
        userId,
        role,
      })),
      skipDuplicates: true,
    });

    await createActivityLog({
      action: "MEMBER_ADDED",
      entityType: "PROJECT",
      entityId: projectId,
      description: `added ${cleanIds.length} member(s) to ${project.name}`,
      actorId: actor.id,
      projectId,
    });

    await invalidateWorkspaceCache();
    revalidatePath(`/projects/${projectId}`);
    revalidatePath("/projects");
    return { success: true, count: cleanIds.length };
  } catch {
    return { error: "Failed to add project members." };
  }
}

export async function duplicateProjectAction(values: {
  sourceProjectId: string;
  name: string;
  code: string;
  color?: string;
  copyTasks?: boolean;
  copyAssignees?: boolean;
  copyMembers?: boolean;
}) {
  try {
    const actor = await requireAuth();
    const cleanName = (values.name || "").trim();
    const cleanCode = (values.code || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");

    if (cleanName.length < 2 || cleanName.length > 120) {
      return { error: "Project name must be between 2 and 120 characters." };
    }
    if (cleanCode.length < 2 || cleanCode.length > 12) {
      return {
        error: "Project code must be 2–12 uppercase letters or numbers.",
      };
    }

    const canCopy =
      actor.role === "ADMIN" ||
      actor.role === "MANAGER" ||
      (await canManageProject(actor, values.sourceProjectId));
    if (!canCopy) {
      return {
        error:
          "Only Admins, Managers, or the Project Lead can copy a project.",
      };
    }

    const hasAccess = await canAccessProject(actor, values.sourceProjectId);
    if (!hasAccess) {
      return { error: "Source project not found or inaccessible." };
    }

    const existingCode = await prisma.project.findUnique({
      where: { code: cleanCode },
      select: { id: true },
    });
    if (existingCode) {
      return { error: `Project code "${cleanCode}" is already in use.` };
    }

    const source = await prisma.project.findUnique({
      where: { id: values.sourceProjectId },
      include: {
        members: { select: { userId: true, role: true } },
        customFields: {
          orderBy: { position: "asc" },
          select: {
            name: true,
            fieldType: true,
            options: true,
            required: true,
            position: true,
          },
        },
        tasks: {
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            parentId: true,
            title: true,
            description: true,
            priority: true,
            assigneeId: true,
            position: true,
            tags: { select: { tagId: true } },
            links: { select: { title: true, url: true } },
          },
        },
      },
    });

    if (!source) {
      return { error: "Source project not found." };
    }

    const copyTasks = values.copyTasks !== false;
    const copyMembers = values.copyMembers !== false;
    const copyAssignees = copyTasks && values.copyAssignees !== false;
    const managerId = actor.role === "ADMIN" ? source.managerId : actor.id;
    const color =
      values.color && /^#[0-9A-Fa-f]{6}$/.test(values.color)
        ? values.color
        : source.color;

    const memberMap = new Map<string, ProjectMemberRole>();
    if (copyMembers) {
      for (const m of source.members) {
        memberMap.set(m.userId, m.role);
      }
    }
    memberMap.set(managerId, "LEAD");
    if (!memberMap.has(actor.id)) {
      memberMap.set(actor.id, "LEAD");
    }

    const allowedAssigneeIds = new Set(memberMap.keys());
    const canSetMayday =
      actor.role === "ADMIN" ||
      actor.role === "MANAGER" ||
      managerId === actor.id;

    const createdProject = await prisma.project.create({
      data: {
        name: cleanName,
        code: cleanCode,
        description: source.description,
        color,
        status: "ACTIVE",
        priority: source.priority,
        managerId,
        members: {
          create: Array.from(memberMap.entries()).map(([userId, role]) => ({
            userId,
            role,
          })),
        },
        ...(source.customFields.length > 0
          ? {
              customFields: {
                create: source.customFields.map((cf) => ({
                  name: cf.name,
                  fieldType: cf.fieldType,
                  options: (cf.options ?? undefined) as
                    | Prisma.InputJsonValue
                    | undefined,
                  required: cf.required,
                  position: cf.position,
                })),
              },
            }
          : {}),
      },
    });

    let copiedTasksCount = 0;

    if (copyTasks && source.tasks.length > 0) {
      const parentTasks = source.tasks.filter((t) => !t.parentId);
      const childTasks = source.tasks.filter((t) => Boolean(t.parentId));
      const parentIdMap = new Map<string, string>();
      let seq = 1;

      for (const t of parentTasks) {
        const priority: Priority =
          t.priority === "MAYDAY" && !canSetMayday ? "HIGH" : t.priority;
        const assigneeId =
          copyAssignees && t.assigneeId && allowedAssigneeIds.has(t.assigneeId)
            ? t.assigneeId
            : null;
        const createdTask = await prisma.task.create({
          data: {
            taskKey: `${cleanCode}-${seq++}`,
            title: t.title,
            description: t.description,
            projectId: createdProject.id,
            parentId: null,
            status: "TODO",
            priority,
            position: t.position,
            progress: 0,
            assigneeId,
            creatorId: actor.id,
            ...(t.tags.length > 0
              ? {
                  tags: {
                    create: t.tags.map((tg) => ({ tagId: tg.tagId })),
                  },
                }
              : {}),
            ...(t.links.length > 0
              ? {
                  links: {
                    create: t.links.map((lnk) => ({
                      title: lnk.title,
                      url: lnk.url,
                      addedById: actor.id,
                    })),
                  },
                }
              : {}),
          },
          select: { id: true },
        });
        parentIdMap.set(t.id, createdTask.id);
        copiedTasksCount++;
      }

      for (const sub of childTasks) {
        const mappedParentId = sub.parentId
          ? parentIdMap.get(sub.parentId)
          : undefined;
        if (!mappedParentId) continue;
        const priority: Priority =
          sub.priority === "MAYDAY" && !canSetMayday ? "HIGH" : sub.priority;
        const assigneeId =
          copyAssignees &&
          sub.assigneeId &&
          allowedAssigneeIds.has(sub.assigneeId)
            ? sub.assigneeId
            : null;
        await prisma.task.create({
          data: {
            taskKey: `${cleanCode}-${seq++}`,
            title: sub.title,
            description: sub.description,
            projectId: createdProject.id,
            parentId: mappedParentId,
            status: "TODO",
            priority,
            position: sub.position,
            progress: 0,
            assigneeId,
            creatorId: actor.id,
            ...(sub.tags.length > 0
              ? {
                  tags: {
                    create: sub.tags.map((tg) => ({ tagId: tg.tagId })),
                  },
                }
              : {}),
            ...(sub.links.length > 0
              ? {
                  links: {
                    create: sub.links.map((lnk) => ({
                      title: lnk.title,
                      url: lnk.url,
                      addedById: actor.id,
                    })),
                  },
                }
              : {}),
          },
        });
        copiedTasksCount++;
      }
    }

    await createActivityLog({
      action: "PROJECT_CREATED",
      entityType: "PROJECT",
      entityId: createdProject.id,
      description: `copied project "${source.name}" into "${createdProject.name}" (${createdProject.code})${copiedTasksCount > 0 ? ` with ${copiedTasksCount} tasks` : ""}`,
      actorId: actor.id,
      projectId: createdProject.id,
    });

    await invalidateWorkspaceCache();
    void indexProjectToElastic({
      id: createdProject.id,
      code: createdProject.code,
      name: createdProject.name,
      description: createdProject.description,
      color: createdProject.color,
      status: createdProject.status,
    }).catch(() => {});

    revalidatePath("/projects");
    revalidatePath("/tasks");
    revalidatePath("/dashboard");

    return {
      success: true,
      projectId: createdProject.id,
      copiedTasksCount,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Failed to copy project.",
    };
  }
}
