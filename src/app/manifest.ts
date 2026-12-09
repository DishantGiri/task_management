import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Taskquay",
    short_name: "Taskquay",
    description:
      "Company work management platform for projects, Agile tasks, Gantt timelines, personal to-dos, and notes.",
    start_url: "/",
    display: "standalone",
    background_color: "#1B1E24",
    theme_color: "#B55E27",
    icons: [
      {
        src: "/brand-logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
