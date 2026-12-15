import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { approveEmployeeAction } from "@/actions/employees";
import type { Role } from "@prisma/client";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** ADMIN: approve a pending account. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() =>
    approveEmployeeAction({
      userId: id,
      role: (["ADMIN", "MANAGER", "EMPLOYEE"].includes(String(body.role)) ? body.role : "EMPLOYEE") as Role,
      departmentId: typeof body.departmentId === "string" ? body.departmentId : null,
      designation: typeof body.designation === "string" ? body.designation : null,
    })
  );
}
