import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { moveTaskKanbanAction } from "@/actions/tasks";
import type { TaskStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Kanban move. QA/Tester rules and dependency blocking are enforced by updateTaskAction. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  const statuses = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"];
  if (typeof body.status !== "string" || !statuses.includes(body.status)) {
    return apiError("VALIDATION", "Invalid status", 400);
  }
  const position = typeof body.position === "number" ? body.position : 0;
  return runAction(() =>
    moveTaskKanbanAction(id, body.status as TaskStatus, position, body.forceBlockedOverride === true)
  );
}
