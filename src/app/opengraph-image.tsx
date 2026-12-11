import { ImageResponse } from "next/og";

export const alt =
  "Taskquay — Projects, tasks, and team chat in one workspace";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const FEATURE_PILLS = [
  "Kanban & Gantt",
  "Team Chat",
  "Notes & To-Dos",
  "Reports & Streaks",
];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0D0E12",
          backgroundImage:
            "radial-gradient(circle at 82% 18%, rgba(226, 151, 99, 0.22) 0%, rgba(181, 94, 39, 0.08) 38%, rgba(13, 14, 18, 0) 68%)",
          padding: "64px 72px",
          color: "#F4F6FA",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          position: "relative",
        }}
      >
        {/* Top Brand Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <svg
              width="56"
              height="56"
              viewBox="0 0 48 48"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="ogTop" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FADEC4" />
                  <stop offset="100%" stopColor="#D47A3E" />
                </linearGradient>
                <linearGradient id="ogBot" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#B8612A" />
                  <stop offset="100%" stopColor="#7E3711" />
                </linearGradient>
              </defs>
              <path
                d="M9 17C9 11.48 13.48 7 19 7H30C32.21 7 34 8.79 34 11V14C34 16.21 32.21 18 30 18H20V28C20 30.21 18.21 32 16 32H13C10.79 32 9 30.21 9 28V17Z"
                fill="url(#ogTop)"
              />
              <path
                d="M39 31C39 36.52 34.52 41 29 41H18C15.79 41 14 39.21 14 37V34C14 31.79 15.79 30 18 30H28V20C28 17.79 29.79 16 32 16H35C37.21 16 39 17.79 39 20V31Z"
                fill="url(#ogBot)"
              />
            </svg>
            <div
              style={{
                fontSize: "34px",
                fontWeight: 700,
                letterSpacing: "-0.03em",
                color: "#F4F6FA",
              }}
            >
              Taskquay
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "8px 18px",
              borderRadius: "9999px",
              border: "1px solid rgba(226, 151, 99, 0.35)",
              backgroundColor: "rgba(226, 151, 99, 0.12)",
              color: "#F0B489",
              fontSize: "18px",
              fontWeight: 600,
            }}
          >
            Company Work Management
          </div>
        </div>

        {/* Center Headline & Feature Pills */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "28px",
            maxWidth: "960px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "62px",
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.035em",
              color: "#FFFFFF",
            }}
          >
            <span>Projects, tasks &amp; team chat</span>
            <span style={{ color: "#E29763" }}>in one workspace.</span>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "14px" }}>
            {FEATURE_PILLS.map((pill) => (
              <div
                key={pill}
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "10px 22px",
                  borderRadius: "9999px",
                  border: "1px solid rgba(255, 255, 255, 0.14)",
                  backgroundColor: "rgba(255, 255, 255, 0.05)",
                  color: "#D1D5DB",
                  fontSize: "20px",
                  fontWeight: 500,
                }}
              >
                {pill}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Footer Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            borderTop: "1px solid rgba(255, 255, 255, 0.1)",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#9CA3AF",
          }}
        >
          <span style={{ color: "#E5E7EB", fontWeight: 600 }}>taskquay.com</span>
          <span>Powered by Fishtail Infosolutions</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
