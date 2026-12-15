import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { addTaskLinkAction } from "@/actions/tasks";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Add an external link to a task. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(
    () =>
      addTaskLinkAction({
        taskId: id,
        url: typeof body.url === "string" ? body.url : "",
        title: typeof body.title === "string" ? body.title : undefined,
      }),
    201
  );
}
