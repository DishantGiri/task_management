import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/permissions";

const HRMS_PUBLIC_URL =
  process.env.HRMS_PUBLIC_ATTENDANCE_URL ||
  "https://api.fishtailhrms.com/api/auth/employee/public";

export const dynamic = "force-dynamic";

interface HrmsEmployeeRecord {
  email?: string | null;
  name?: string | null;
  role?: string | null;
  employmentType?: string | null;
  clockInTime?: string | null;
  clockOutTime?: string | null;
  attendanceStatus?: string | null;
  hoursWorked?: number | null;
  attendance?: {
    date?: string | null;
    clockInTime?: string | null;
    clockOutTime?: string | null;
    status?: string | null;
    hoursWorked?: number | null;
    isHalfDay?: boolean;
    isRemote?: boolean;
  } | null;
}

interface HrmsPublicResponse {
  success?: boolean;
  date?: string;
  employees?: HrmsEmployeeRecord[];
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const res = await fetch(HRMS_PUBLIC_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { found: false, error: `HRMS responded with ${res.status}` },
        { status: 502 }
      );
    }

    const json = (await res.json()) as HrmsPublicResponse;
    const employees = Array.isArray(json.employees) ? json.employees : [];
    const targetEmail = user.email.trim().toLowerCase();

    const match = employees.find(
      (e) =>
        typeof e.email === "string" &&
        e.email.trim().toLowerCase() === targetEmail
    );

    if (!match) {
      return NextResponse.json({
        found: false,
        date: json.date ?? null,
        clockInTime: null,
        clockOutTime: null,
        attendanceStatus: null,
        hoursWorked: 0,
        isHalfDay: false,
        isRemote: false,
        employmentType: "fulltime",
        shiftTargetHours: 8,
        shiftCompletedPercent: 0,
      });
    }

    const att = match.attendance;
    const clockInTime = att?.clockInTime ?? match.clockInTime ?? null;
    const clockOutTime = att?.clockOutTime ?? match.clockOutTime ?? null;
    const attendanceStatus = att?.status ?? match.attendanceStatus ?? null;
    const rawHours = att?.hoursWorked ?? match.hoursWorked ?? 0;
    const hoursWorked =
      typeof rawHours === "number" && Number.isFinite(rawHours) ? rawHours : 0;

    const rawType = (match.employmentType || match.role || "")
      .trim()
      .toLowerCase();
    const isIntern = rawType.includes("intern");
    const isHalfDay = Boolean(att?.isHalfDay);
    const fullShiftHours = isIntern ? 7 : 8;
    const shiftTargetHours = isHalfDay ? fullShiftHours / 2 : fullShiftHours;
    const shiftCompletedPercent =
      shiftTargetHours > 0
        ? Math.min(100, Math.round((hoursWorked / shiftTargetHours) * 100))
        : 0;

    return NextResponse.json({
      found: true,
      date: att?.date ?? json.date ?? null,
      clockInTime,
      clockOutTime,
      attendanceStatus,
      hoursWorked,
      isHalfDay,
      isRemote: Boolean(att?.isRemote),
      employmentType: isIntern ? "intern" : "fulltime",
      shiftTargetHours,
      shiftCompletedPercent,
      fetchedAt: Date.now(),
    });
  } catch {
    return NextResponse.json(
      { found: false, error: "Unable to reach HRMS attendance service" },
      { status: 502 }
    );
  }
}
