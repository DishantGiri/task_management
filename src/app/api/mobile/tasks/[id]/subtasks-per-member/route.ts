import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { createSubtasksPerMemberAction } from "@/actions/tasks";
import type { Priority } from "@prisma/client";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Create one subtask per selected member. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  const assigneeIds = Array.isArray(body.assigneeIds) ? body.assigneeIds.filter((v): v is string => typeof v === "string") : [];
  return runAction(
    () =>
      createSubtasksPerMemberAction({
        parentTaskId: id,
        assigneeIds,
        title: typeof body.title === "string" ? body.title : undefined,
        priority: typeof body.priority === "string" ? (body.priority as Priority) : undefined,
        dueDate: typeof body.dueDate === "string" ? body.dueDate : null,
      }),
    201
  );
}
