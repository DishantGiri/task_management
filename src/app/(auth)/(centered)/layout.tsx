import type { Metadata } from "next";
import { BrandLogo } from "@/components/shared/brand-logo";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function CenteredAuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0C0F] flex flex-col justify-between items-center p-4">
      <div className="w-full max-w-[380px] my-auto py-8">
        <div className="flex items-center justify-center mb-8">
          <BrandLogo variant="full" size="lg" />
        </div>
        {children}
      </div>

      <footer className="w-full max-w-[520px] py-3 text-center text-[11.5px] text-[#737987]">
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <span>
            Powered by{" "}
            <a
              href="https://fishtailinfosolutions.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#20232B] dark:text-[#F4F6FA] hover:text-[#B55E27] transition-colors underline-offset-2 hover:underline"
            >
              Fishtail Infosolutions
            </a>
          </span>
          <span className="text-[#9CA3AF]">·</span>
          <span>
            Designed and built with love by{" "}
            <a
              href="https://dishantgiri.com.np"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#20232B] dark:text-[#F4F6FA] hover:text-[#B55E27] transition-colors underline-offset-2 hover:underline"
            >
              Dishant Giri
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
