import type { Metadata } from "next";
import { NotFound } from "@/components/ui/ghost-404-page";

export const metadata: Metadata = {
  title: "Page Not Found",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFoundPage() {
  return <NotFound />;
}
