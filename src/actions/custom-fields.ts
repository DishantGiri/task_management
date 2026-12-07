"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  canEditTask,
  canManageProject,
  createActivityLog,
  requireAuth,
} from "@/lib/permissions";
import { invalidateWorkspaceCache } from "@/lib/cache/redis";

const CUSTOM_FIELD_TYPES = [
  "TEXT",
  "NUMBER",
  "DATE",
  "SELECT",
  "CHECKBOX",
  "URL",
] as const;

const createCustomFieldSchema = z.object({
  projectId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, "Field name is required")
    .max(80, "Field name must be 80 characters or fewer"),
  fieldType: z.enum(CUSTOM_FIELD_TYPES).default("TEXT"),
  options: z.array(z.string().trim().min(1)).default([]),
  required: z.boolean().default(false),
});

const updateCustomFieldSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80).optional(),
  fieldType: z.enum(CUSTOM_FIELD_TYPES).optional(),
  options: z.array(z.string().trim().min(1)).optional(),
  required: z.boolean().optional(),
});

export async function createProjectCustomFieldAction(values: unknown) {
  try {
    const user = await requireAuth();
    const parsed = createCustomFieldSchema.safeParse(values);
    if (!parsed.success) {
      return {
        error: parsed.error.errors[0]?.message || "Invalid custom field.",
      };
    }

    const data = parsed.data;
    const allowed = await canManageProject(user, data.projectId);
    if (!allowed) {
      return {
        error:
          "Only Admins or Project Managers for this project can manage custom fields.",
      };
    }

    if (data.fieldType === "SELECT" && data.options.length === 0) {
      return { error: "Select fields must have at least one option." };
    }

    const existing = await prisma.projectCustomField.findFirst({
      where: { projectId: data.projectId, name: data.name },
      select: { id: true },
    });
    if (existing) {
      return {
        error: `A custom field named "${data.name}" already exists in this project.`,
      };
    }

    const maxPos = await prisma.projectCustomField.aggregate({
      where: { projectId: data.projectId },
      _max: { position: true },
    });

    const field = await prisma.projectCustomField.create({
      data: {
        projectId: data.projectId,
        name: data.name,
        fieldType: data.fieldType,
        options: data.fieldType === "SELECT" ? data.options : undefined,
        required: data.required,
        position: (maxPos._max.position ?? -1) + 1,
      },
    });

    await createActivityLog({
      action: "CUSTOM_FIELD_CREATED",
      entityType: "PROJECT",
      entityId: data.projectId,
      description: `added custom task field "${field.name}" (${field.fieldType})`,
      actorId: user.id,
      projectId: data.projectId,
    });

    await invalidateWorkspaceCache();
    revalidatePath(`/projects/${data.projectId}`);
    return {
      success: true,
      field: {
        id: field.id,
        projectId: field.projectId,
        name: field.name,
        fieldType: field.fieldType,
        options: Array.isArray(field.options)
          ? (field.options as unknown[]).map(String)
          : [],
        required: field.required,
        position: field.position,
      },
    };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Failed to create custom field.",
    };
  }
}

export async function updateProjectCustomFieldAction(values: unknown) {
  try {
    const user = await requireAuth();
    const parsed = updateCustomFieldSchema.safeParse(values);
    if (!parsed.success) {
      return {
        error: parsed.error.errors[0]?.message || "Invalid custom field.",
      };
    }

    const existing = await prisma.projectCustomField.findUnique({
      where: { id: parsed.data.id },
      select: { id: true, projectId: true, fieldType: true },
    });
    if (!existing) return { error: "Custom field not found." };

    const allowed = await canManageProject(user, existing.projectId);
    if (!allowed) {
      return {
        error:
          "Only Admins or Project Managers for this project can edit custom fields.",
      };
    }

    const nextType = parsed.data.fieldType ?? existing.fieldType;
    if (
      nextType === "SELECT" &&
      parsed.data.options !== undefined &&
      parsed.data.options.length === 0
    ) {
      return { error: "Select fields must have at least one option." };
    }

    await prisma.projectCustomField.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.fieldType !== undefined
          ? { fieldType: parsed.data.fieldType }
          : {}),
        ...(parsed.data.options !== undefined
          ? { options: parsed.data.options }
          : {}),
        ...(parsed.data.required !== undefined
          ? { required: parsed.data.required }
          : {}),
      },
    });

    await invalidateWorkspaceCache();
    revalidatePath(`/projects/${existing.projectId}`);
    return { success: true };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Failed to update custom field.",
    };
  }
}

export async function deleteProjectCustomFieldAction(fieldId: string) {
  try {
    const user = await requireAuth();
    const existing = await prisma.projectCustomField.findUnique({
      where: { id: fieldId },
      select: { id: true, projectId: true, name: true },
    });
    if (!existing) return { error: "Custom field not found." };

    const allowed = await canManageProject(user, existing.projectId);
    if (!allowed) {
      return {
        error:
          "Only Admins or Project Managers for this project can delete custom fields.",
      };
    }

    await prisma.projectCustomField.delete({ where: { id: fieldId } });

    await createActivityLog({
      action: "CUSTOM_FIELD_DELETED",
      entityType: "PROJECT",
      entityId: existing.projectId,
      description: `removed custom task field "${existing.name}"`,
      actorId: user.id,
      projectId: existing.projectId,
    });

    await invalidateWorkspaceCache();
    revalidatePath(`/projects/${existing.projectId}`);
    return { success: true };
  } catch {
    return { error: "Failed to delete custom field." };
  }
}

export async function saveTaskCustomFieldValuesAction(
  taskId: string,
  values: { fieldId: string; value: string }[]
) {
  try {
    const user = await requireAuth();
    const perm = await canEditTask(user, taskId);
    if (!perm.allowed) {
      return { error: "You do not have permission to update this task." };
    }

    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: {
        id: true,
        projectId: true,
        project: {
          select: {
            customFields: {
              select: { id: true, name: true, required: true },
            },
          },
        },
      },
    });
    if (!task) return { error: "Task not found." };

    const validFieldIds = new Set(task.project.customFields.map((f) => f.id));
    const filtered = values.filter((v) => validFieldIds.has(v.fieldId));

    // Validate required custom fields
    const valueMap = new Map(filtered.map((v) => [v.fieldId, v.value.trim()]));
    for (const f of task.project.customFields) {
      if (f.required && !valueMap.get(f.id)) {
        return { error: `Custom field "${f.name}" is required.` };
      }
    }

    for (const item of filtered) {
      const trimmed = item.value.trim();
      if (!trimmed) {
        await prisma.taskCustomFieldValue.deleteMany({
          where: { taskId, fieldId: item.fieldId },
        });
      } else {
        await prisma.taskCustomFieldValue.upsert({
          where: { taskId_fieldId: { taskId, fieldId: item.fieldId } },
          update: { value: trimmed },
          create: { taskId, fieldId: item.fieldId, value: trimmed },
        });
      }
    }

    revalidatePath("/tasks");
    revalidatePath(`/projects/${task.projectId}`);
    return { success: true };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Failed to save custom field values.",
    };
  }
}
