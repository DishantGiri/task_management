import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { createDepartmentAction } from "@/actions/employees";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Departments with members; ADMIN create. */
export async function GET(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  void request;
  const data = await prisma.department.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      _count: { select: { users: true } },
      users: {
        where: { status: "ACTIVE" },
        select: { id: true, name: true, avatarUrl: true, designation: true, role: true },
        orderBy: { name: "asc" },
      },
    },
  });
  return NextResponse.json({ data });
}

export async function POST(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => createDepartmentAction(body), 201);
}
