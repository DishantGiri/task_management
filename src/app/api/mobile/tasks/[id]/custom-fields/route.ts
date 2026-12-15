import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { saveTaskCustomFieldValuesAction } from "@/actions/custom-fields";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Save custom field values for a task. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  const values = Array.isArray(body.values)
    ? body.values
        .filter((v): v is { fieldId: unknown; value: unknown } => typeof v === "object" && v !== null)
        .map((v) => ({ fieldId: String(v.fieldId ?? ""), value: String(v.value ?? "") }))
    : [];
  return runAction(() => saveTaskCustomFieldValuesAction(id, values));
}
