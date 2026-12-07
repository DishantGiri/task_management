import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.AUTH_URL ||
  "https://lakshya.dailyworkreport.com"
).replace(/\/+$/, "");

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

async function handleClockoutCheck(rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return jsonResponse({ error: "Valid employee email is required." }, 400);
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, status: true },
  });

  if (!user || user.status === "INACTIVE") {
    return jsonResponse({
      email,
      canClockOut: true,
      hasPendingMayday: false,
      pendingMaydayCount: 0,
      message: "Clear to clock out. No pending MAYDAY tasks.",
      pendingTasks: [],
    });
  }

  // Find any open (not DONE) MAYDAY tasks assigned to or collaborated on by this employee
  const pendingMaydayTasks = await prisma.task.findMany({
    where: {
      priority: "MAYDAY",
      status: { not: "DONE" },
      OR: [
        { assigneeId: user.id },
        { collaborators: { some: { userId: user.id } } },
      ],
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      taskKey: true,
      title: true,
      status: true,
      dueDate: true,
      parentId: true,
      project: { select: { name: true, code: true } },
    },
  });

  const pendingMaydayCount = pendingMaydayTasks.length;
  const canClockOut = pendingMaydayCount === 0;

  return jsonResponse({
    email: user.email,
    employeeName: user.name,
    canClockOut,
    hasPendingMayday: !canClockOut,
    pendingMaydayCount,
    message: canClockOut
      ? "Clear to clock out. No pending MAYDAY tasks."
      : `Clock-out blocked: ${pendingMaydayCount} pending MAYDAY ${
          pendingMaydayCount === 1 ? "task" : "tasks"
        } must be completed today.`,
    pendingTasks: pendingMaydayTasks.map((t) => ({
      id: t.id,
      taskKey: t.taskKey,
      title: t.title,
      status: t.status,
      dueDate: t.dueDate?.toISOString() ?? null,
      projectCode: t.project.code,
      projectName: t.project.name,
      url: `${APP_BASE_URL}/tasks?taskId=${t.parentId || t.id}`,
    })),
  });
}

/**
 * Public endpoint: POST /api/hrms/clockout-check
 * Body: { "email": "employee@fishtailinfosolutions.com" }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email =
      typeof body?.email === "string"
        ? body.email
        : typeof body?.mail === "string"
        ? body.mail
        : "";
    return handleClockoutCheck(email);
  } catch {
    return jsonResponse({ error: "Invalid request payload." }, 400);
  }
}

/**
 * Public endpoint: GET /api/hrms/clockout-check?email=employee@fishtailinfosolutions.com
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const email = searchParams.get("email") || searchParams.get("mail") || "";
  return handleClockoutCheck(email);
}
