import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/permissions";
import { runAutoDailyBackupIfDue } from "@/lib/backup";

export const dynamic = "force-dynamic";

async function isAuthorized(request: NextRequest): Promise<boolean> {
  const expectedSecret = process.env.CRON_SECRET;
  if (expectedSecret) {
    const authHeader = request.headers.get("authorization") || "";
    const querySecret = request.nextUrl.searchParams.get("secret") || "";
    if (
      authHeader === `Bearer ${expectedSecret}` ||
      querySecret === expectedSecret
    ) {
      return true;
    }
  }
  const user = await getCurrentUser();
  return Boolean(user && user.role === "ADMIN");
}

async function handle(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runAutoDailyBackupIfDue();
    return NextResponse.json({
      ok: true,
      created: result.created,
      backup: result.backup,
      message: result.created
        ? `Created daily backup ${result.backup?.fileName}`
        : `Today's daily backup already exists (${result.backup?.fileName})`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run daily backup",
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
