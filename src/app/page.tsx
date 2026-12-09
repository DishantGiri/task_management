import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/permissions";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: { absolute: "Taskquay: projects, tasks and team chat in one workspace" },
  description:
    "Taskquay brings your company's projects, tasks and team chat together. Kanban, list, calendar and timeline views, direct messages and groups, meetings with reminders, notes, leaderboards and reports.",
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const user = await getAuthenticatedUser();
  if (user) {
    redirect(user.status === "ACTIVE" ? "/dashboard" : "/pending-approval");
  }
  return <LandingPage />;
}
