import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { getMeetingCapabilities } from "@/lib/meetings/capabilities";
import { canUserSeeMeeting } from "@/lib/meetings/security";
import {
  MEETING_SUMMARY_INCLUDE,
  serializeMeetingSummary,
} from "@/lib/meetings/serializers";
import { getLiveMeetingCounts } from "@/lib/meetings/realtime";
import { MeetingsHubClient } from "@/components/meetings/meetings-hub-client";

export const dynamic = "force-dynamic";

export default async function MeetingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [rows, projects, users] = await Promise.all([
    prisma.meeting.findMany({
      include: MEETING_SUMMARY_INCLUDE,
      orderBy: [{ status: "asc" }, { startsAt: "desc" }],
      take: 100,
    }),
    prisma.project.findMany({
      where:
        user.role === "ADMIN"
          ? { status: { not: "ARCHIVED" } }
          : {
              status: { not: "ARCHIVED" },
              OR: [
                { managerId: user.id },
                { members: { some: { userId: user.id } } },
              ],
            },
      select: { id: true, code: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        email: true,
        designation: true,
        department: { select: { name: true } },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const visible = [];
  for (const row of rows) {
    if (await canUserSeeMeeting(user, row)) visible.push(row);
  }
  const counts = getLiveMeetingCounts(visible.map((r) => r.id));

  return (
    <MeetingsHubClient
      initialMeetings={visible.map((r) =>
        serializeMeetingSummary(r, counts.get(r.id) ?? 0)
      )}
      initialCapabilities={getMeetingCapabilities()}
      projects={projects}
      users={users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        designation: u.designation,
        departmentName: u.department?.name ?? null,
      }))}
      currentUserId={user.id}
    />
  );
}
