"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/permissions";

const STICKY_COLORS = ["amber", "lavender", "mint", "sky", "rose"] as const;

const createStickySchema = z.object({
  title: z.string().max(120).optional(),
  content: z.string().max(10000).optional(),
  color: z.enum(STICKY_COLORS).default("amber"),
  posX: z.number().int().min(0).max(5000).optional(),
  posY: z.number().int().min(0).max(10000).optional(),
  zIndex: z.number().int().min(1).max(100000).optional(),
});

const updateStickySchema = z.object({
  id: z.string().min(1),
  title: z.string().max(120).optional(),
  content: z.string().max(10000).optional(),
  color: z.enum(STICKY_COLORS).optional(),
  isPinned: z.boolean().optional(),
  posX: z.number().int().min(0).max(5000).optional(),
  posY: z.number().int().min(0).max(10000).optional(),
  zIndex: z.number().int().min(1).max(100000).optional(),
});

export async function createStickyNoteAction(values?: unknown) {
  try {
    const user = await requireAuth();
    const parsed = createStickySchema.safeParse(values || {});
    if (!parsed.success) {
      return { error: "Invalid sticky note data." };
    }

    const [minPos, maxZ] = await Promise.all([
      prisma.stickyNote.aggregate({
        where: { userId: user.id },
        _min: { position: true },
      }),
      prisma.stickyNote.aggregate({
        where: { userId: user.id },
        _max: { zIndex: true },
      }),
    ]);

    const note = await prisma.stickyNote.create({
      data: {
        userId: user.id,
        title: parsed.data.title?.trim() || "",
        content: parsed.data.content || "",
        color: parsed.data.color,
        position: (minPos._min.position ?? 1) - 1,
        posX: parsed.data.posX ?? null,
        posY: parsed.data.posY ?? null,
        zIndex: parsed.data.zIndex ?? (maxZ._max.zIndex ?? 0) + 1,
      },
    });

    revalidatePath("/sticky-notes");
    return {
      success: true,
      note: {
        id: note.id,
        title: note.title,
        content: note.content,
        color: note.color as (typeof STICKY_COLORS)[number],
        isPinned: note.isPinned,
        position: note.position,
        posX: note.posX,
        posY: note.posY,
        zIndex: note.zIndex,
        createdAt: note.createdAt.toISOString(),
        updatedAt: note.updatedAt.toISOString(),
      },
    };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Failed to create sticky note.",
    };
  }
}

export async function updateStickyNoteAction(values: unknown) {
  try {
    const user = await requireAuth();
    const parsed = updateStickySchema.safeParse(values);
    if (!parsed.success) {
      return { error: "Invalid sticky note update." };
    }

    const existing = await prisma.stickyNote.findFirst({
      where: { id: parsed.data.id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      return { error: "Sticky note not found." };
    }

    const updateData: Record<string, unknown> = {};
    if (parsed.data.title !== undefined)
      updateData.title = parsed.data.title.slice(0, 120);
    if (parsed.data.content !== undefined)
      updateData.content = parsed.data.content;
    if (parsed.data.color !== undefined) updateData.color = parsed.data.color;
    if (parsed.data.isPinned !== undefined)
      updateData.isPinned = parsed.data.isPinned;
    if (parsed.data.posX !== undefined) updateData.posX = parsed.data.posX;
    if (parsed.data.posY !== undefined) updateData.posY = parsed.data.posY;
    if (parsed.data.zIndex !== undefined) updateData.zIndex = parsed.data.zIndex;

    const updated = await prisma.stickyNote.update({
      where: { id: existing.id },
      data: updateData,
    });

    revalidatePath("/sticky-notes");
    return {
      success: true,
      updatedAt: updated.updatedAt.toISOString(),
    };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Failed to update sticky note.",
    };
  }
}

export async function deleteStickyNoteAction(id: string) {
  try {
    const user = await requireAuth();
    const existing = await prisma.stickyNote.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      return { error: "Sticky note not found." };
    }

    await prisma.stickyNote.delete({ where: { id: existing.id } });
    revalidatePath("/sticky-notes");
    return { success: true };
  } catch {
    return { error: "Failed to delete sticky note." };
  }
}

export async function saveStickyLayoutAction(
  items: { id: string; posX: number; posY: number; zIndex: number }[]
) {
  try {
    const user = await requireAuth();
    if (items.length === 0) return { success: true };

    await prisma.$transaction(
      items.map((item, idx) =>
        prisma.stickyNote.updateMany({
          where: { id: item.id, userId: user.id },
          data: {
            posX: Math.max(0, Math.round(item.posX)),
            posY: Math.max(0, Math.round(item.posY)),
            zIndex: Math.max(1, Math.round(item.zIndex)),
            position: idx,
          },
        })
      )
    );

    revalidatePath("/sticky-notes");
    return { success: true };
  } catch {
    return { error: "Failed to save sticky note layout." };
  }
}
