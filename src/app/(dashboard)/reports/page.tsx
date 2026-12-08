import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAccessibleProjectIds, getCurrentUser } from "@/lib/permissions";
import { getProjectsList } from "@/lib/queries";
import { getEmployeesStreaksForReports } from "@/lib/queries/streak";
import { ReportsClient } from "@/components/dashboard/reports-client";

export default async function ReportsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?reauth=1");

  // Only Admin and Manager can access Reports
  if (user.role === "EMPLOYEE") {
    redirect("/dashboard");
  }

  const isAdmin = user.role === "ADMIN";
  const accessibleProjectIds = await getAccessibleProjectIds(user);
  const projectFilter =
    accessibleProjectIds !== null ? { in: accessibleProjectIds } : undefined;

  const scopedUserWhere = isAdmin
    ? { status: { not: "INACTIVE" as const } }
    : {
        status: "ACTIVE" as const,
        OR: [
          {
            projectMemberships: {
              some: { projectId: projectFilter ?? { in: [] } },
            },
          },
          {
            managedProjects: {
              some: { id: projectFilter ?? { in: [] } },
            },
          },
          {
            assignedTasks: {
              some: { projectId: projectFilter ?? { in: [] } },
            },
          },
        ],
      };

  const [tasks, projects, users, allDepartments] = await Promise.all([
    prisma.task.findMany({
      where: {
        parentId: null,
        ...(projectFilter ? { projectId: projectFilter } : {}),
      },
      select: {
        id: true,
        projectId: true,
        assigneeId: true,
        status: true,
        priority: true,
        createdAt: true,
        dueDate: true,
        completedAt: true,
      },
    }),
    getProjectsList(user),
    prisma.user.findMany({
      where: scopedUserWhere,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        departmentId: true,
        avatarUrl: true,
      },
    }),
    prisma.department.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  // For Managers, only show departments represented in their project team
  const departments = isAdmin
    ? allDepartments
    : allDepartments.filter((d) => users.some((u) => u.departmentId === d.id));

  const employeeStreaks = await getEmployeesStreaksForReports({
    userIds: users.map((u) => u.id),
    projectIds: accessibleProjectIds,
  });

  return (
    <ReportsClient
      dataset={{
        tasks: tasks.map((t) => ({
          id: t.id,
          projectId: t.projectId,
          assigneeId: t.assigneeId,
          status: t.status,
          priority: t.priority,
          createdAt: t.createdAt.toISOString(),
          dueDate: t.dueDate ? t.dueDate.toISOString() : null,
          completedAt: t.completedAt ? t.completedAt.toISOString() : null,
        })),
        projects: projects.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          color: p.color,
          status: p.status,
          managerName: p.manager.name,
        })),
        users,
        departments,
        employeeStreaks,
      }}
    />
  );
}
