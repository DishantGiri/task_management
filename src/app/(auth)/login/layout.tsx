import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to your Taskquay company workspace with your Google account.",
  alternates: {
    canonical: "/login",
  },
  openGraph: {
    title: "Sign In | Taskquay",
    description:
      "Sign in to your Taskquay company workspace with your Google account.",
    url: "/login",
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
