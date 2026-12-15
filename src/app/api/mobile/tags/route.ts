import { NextRequest, NextResponse } from "next/server";
import { apiError, readJson, requireMobileUser, runAction } from "@/lib/mobile/http";
import { createTagAction } from "@/actions/employees";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Tags; ADMIN/MANAGER create. */
export async function GET(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  void request;
  const data = await prisma.tag.findMany({ orderBy: { name: "asc" } });
  return NextResponse.json({ data });
}

export async function POST(request: NextRequest) {
  const auth = await requireMobileUser();
  if (auth instanceof NextResponse) return auth;
  const body = (await readJson<Record<string, unknown>>(request)) ?? {};
  return runAction(() => createTagAction(body), 201);
}
