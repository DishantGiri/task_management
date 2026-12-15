import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { createOfficeHolidayAction } from "@/actions/holidays";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Office holidays; ADMIN create. */
export async function GET(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  void request;
  const data = await prisma.officeHoliday.findMany({ orderBy: { date: "asc" } });
  return NextResponse.json({ data });
}

export async function POST(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(
    () =>
      createOfficeHolidayAction({
        date: typeof body.date === "string" ? body.date : "",
        name: typeof body.name === "string" ? body.name : "",
      }),
    201
  );
}
