"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/permissions";
import { invalidateWorkspaceCache } from "@/lib/cache/redis";

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [yStr, mStr, dStr] = dateStr.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const parsed = new Date(y, m - 1, d);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

export async function createOfficeHolidayAction(input: {
  date: string;
  name: string;
}) {
  try {
    const user = await requireAuth();
    if (user.role !== "ADMIN") {
      return { error: "Only Admins can manage office holidays." };
    }

    const date = (input.date || "").trim();
    if (!isValidIsoDate(date)) {
      return { error: "Please select a valid holiday date." };
    }

    const name = (input.name || "").trim();
    if (name.length < 2 || name.length > 120) {
      return { error: "Holiday name must be between 2 and 120 characters." };
    }

    const existing = await prisma.officeHoliday.findUnique({
      where: { date },
      select: { id: true },
    });
    if (existing) {
      return { error: "A holiday is already set for this date." };
    }

    const created = await prisma.officeHoliday.create({
      data: {
        date,
        name,
        createdById: user.id,
      },
      select: {
        id: true,
        date: true,
        name: true,
      },
    });

    await invalidateWorkspaceCache();
    revalidatePath("/settings");
    revalidatePath("/dashboard");
    revalidatePath("/reports");

    return { success: true, holiday: created };
  } catch {
    return { error: "Failed to add office holiday." };
  }
}

export async function deleteOfficeHolidayAction(id: string) {
  try {
    const user = await requireAuth();
    if (user.role !== "ADMIN") {
      return { error: "Only Admins can manage office holidays." };
    }

    await prisma.officeHoliday.delete({ where: { id } });

    await invalidateWorkspaceCache();
    revalidatePath("/settings");
    revalidatePath("/dashboard");
    revalidatePath("/reports");

    return { success: true };
  } catch {
    return { error: "Failed to remove office holiday." };
  }
}
