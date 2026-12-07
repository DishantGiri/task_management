import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";

export const dynamic = "force-dynamic";

/** Everyone in the workspace you can start a conversation with. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const users = await prisma.user.findMany({
    where: { status: "ACTIVE", id: { not: user.id } },
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
      designation: true,
      department: { select: { name: true } },
    },
    orderBy: { name: "asc" },
    take: 1000,
  });

  return NextResponse.json({
    data: users.map(({ department, ...u }) => ({
      ...u,
      departmentName: department?.name ?? null,
    })),
  });
}
