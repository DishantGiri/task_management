import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ServerClockSync } from "@/components/shared/server-clock-sync";
import { ThemeProvider } from "@/components/shared/theme-provider";
import { OfflineMonitor } from "@/components/shared/offline-monitor";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const SITE_URL = "https://taskquay.com";
const DEFAULT_TITLE = "Taskquay — Projects, Tasks & Team Chat in One Workspace";

const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem("meridian-theme");var d=s==="light"?false:true;if(s==="system"){d=window.matchMedia("(prefers-color-scheme: dark)").matches;}if(d){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}else{document.documentElement.classList.remove("dark");document.documentElement.style.colorScheme="light";}var u=localStorage.getItem("meridian-ui-theme");if(u==="classic"){document.documentElement.dataset.uiTheme="classic";document.querySelectorAll('link[rel="icon"],link[rel="shortcut icon"]').forEach(function(l){l.href="/favicon-classic.png?v=1";});}else{delete document.documentElement.dataset.uiTheme;}}catch(e){}})();`;

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Taskquay",
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/brand-logo.png`,
        width: 512,
        height: 512,
      },
      parentOrganization: {
        "@type": "Organization",
        name: "Fishtail Infosolutions",
        url: "https://fishtailinfosolutions.com",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Taskquay",
      url: SITE_URL,
      inLanguage: "en-US",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: "Taskquay",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: SITE_URL,
      image: `${SITE_URL}/opengraph-image`,
      description:
        "Taskquay is a company work management platform to plan projects, organize Agile tasks, track Gantt milestones, manage personal to-dos, collaborate in team chat, and write rich notes.",
      publisher: { "@id": `${SITE_URL}/#organization` },
      featureList: [
        "Project & Kanban Task Management",
        "Gantt Timelines & Milestones",
        "Real-Time Team Chat & Meetings",
        "Personal To-Dos & Rich Collaborative Notes",
        "Work Streaks, XP Leaderboard & Delivery Reports",
      ],
    },
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F8FA" },
    { media: "(prefers-color-scheme: dark)", color: "#090A0C" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Taskquay",
  category: "productivity",
  manifest: "/manifest.webmanifest",
  title: {
    default: DEFAULT_TITLE,
    template: "%s | Taskquay",
  },
  description:
    "Modern company work management platform for projects, Agile tasks, Gantt timelines, personal to-dos, rich notes, teams, and delivery insights.",
  keywords: [
    "Taskquay",
    "work management",
    "project management",
    "task tracking",
    "Kanban board",
    "Gantt chart",
    "team collaboration",
    "notes workspace",
  ],
  authors: [{ name: "Taskquay" }],
  creator: "Taskquay",
  publisher: "Taskquay",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-video-preview": -1,
      "max-snippet": -1,
    },
  },
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: "Taskquay",
    title: DEFAULT_TITLE,
    description:
      "Modern company work management platform for projects, Agile tasks, Gantt timelines, personal to-dos, rich notes, and team delivery insights.",
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description:
      "Modern company work management platform for projects, Agile tasks, Gantt timelines, notes, and team delivery insights.",
  },
  icons: {
    icon: "/favicon.png?v=3",
    shortcut: "/favicon.png?v=3",
    apple: "/brand-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
      </head>
      <body className="font-sans min-h-screen bg-[#F7F8FA] text-[#20232B]">
        <ServerClockSync serverNowMs={Date.now()} />
        <ThemeProvider>
          <OfflineMonitor />
          <TooltipProvider delayDuration={200}>
            {children}
            <Toaster
              position="bottom-right"
              toastOptions={{
                style: {
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  color: "hsl(var(--foreground))",
                  fontSize: "14.5px",
                  fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
                },
              }}
            />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
