import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/login"],
        disallow: [
          "/api/",
          "/dashboard",
          "/projects",
          "/tasks",
          "/my-tasks",
          "/calendar",
          "/personal-tasks",
          "/sticky-notes",
          "/notes",
          "/inbox",
          "/feed",
          "/chat",
          "/leaderboard",
          "/team",
          "/departments",
          "/reports",
          "/settings",
          "/pending-approval",
          "/google-popup",
          "/popup-complete",
        ],
      },
    ],
    sitemap: "https://taskquay.com/sitemap.xml",
    host: "https://taskquay.com",
  };
}
