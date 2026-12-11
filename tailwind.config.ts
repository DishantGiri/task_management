import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "var(--font-plus-jakarta)",
          '"Plus Jakarta Sans"',
          '"DM Sans"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        mono: [
          "var(--font-jetbrains-mono)",
          '"JetBrains Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "monospace",
        ],
      },
      fontSize: {
        xs: ["0.84rem", { lineHeight: "1.25rem" }],
        sm: ["0.94rem", { lineHeight: "1.4rem" }],
        base: ["1.02rem", { lineHeight: "1.55rem" }],
        lg: ["1.15rem", { lineHeight: "1.65rem" }],
        xl: ["1.32rem", { lineHeight: "1.8rem" }],
        "2xl": ["1.6rem", { lineHeight: "2.05rem" }],
      },
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          hover: "#9E4F1E",
          soft: "#FBF2EC",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        surface: "#FFFFFF",
        canvas: "#F7F8FA",
        ink: {
          DEFAULT: "#20232B",
          secondary: "#737987",
          muted: "#9CA3AF",
        },
        status: {
          success: "#16A34A",
          warning: "#F59E0B",
          danger: "#EF4444",
          info: "#3B82F6",
        },
      },
      borderRadius: {
        none: "0px",
        sm: "10px",
        DEFAULT: "14px",
        md: "16px",
        lg: "20px",
        xl: "24px",
        "2xl": "28px",
        "3xl": "34px",
        full: "9999px",
      },
      boxShadow: {
        subtle: "0 1px 2px 0 rgba(16, 24, 40, 0.04)",
        card: "0 1px 3px 0 rgba(16, 24, 40, 0.06), 0 1px 2px -1px rgba(16, 24, 40, 0.04)",
        drawer: "-8px 0 24px -12px rgba(16, 24, 40, 0.14)",
        morphic:
          "inset 0 1px 0 rgba(255, 255, 255, 0.075), 0 14px 36px -14px rgba(0, 0, 0, 0.78)",
        "morphic-inset": "inset 0 2px 5px rgba(0, 0, 0, 0.55)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
