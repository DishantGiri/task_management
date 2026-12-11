import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/permissions";
import { LandingPage } from "@/components/landing/landing-page";

const LANDING_TITLE = "Taskquay: projects, tasks and team chat in one workspace";
const LANDING_DESCRIPTION =
  "Taskquay unifies your company's projects, Kanban & Gantt tasks, team chat, meetings, notes, and delivery reports in one fast workspace.";

export const metadata: Metadata = {
  title: { absolute: LANDING_TITLE },
  description: LANDING_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    title: LANDING_TITLE,
    description: LANDING_DESCRIPTION,
    url: "/",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: LANDING_TITLE,
    description: LANDING_DESCRIPTION,
  },
};

export default async function HomePage() {
  const user = await getAuthenticatedUser();
  if (user) {
    redirect(user.status === "ACTIVE" ? "/dashboard" : "/pending-approval");
  }
  return <LandingPage />;
}
