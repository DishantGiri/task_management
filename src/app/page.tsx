import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/permissions";
import { LandingPage } from "@/components/landing/landing-page";

const LANDING_TITLE = "Taskquay: projects, tasks and team chat in one workspace";
const LANDING_DESCRIPTION =
  "Taskquay brings your company's projects, tasks and team chat together. Kanban, list, calendar and timeline views, direct messages and groups, meetings with reminders, notes, leaderboards and reports.";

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
