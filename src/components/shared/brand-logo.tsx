import { useId } from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "full" | "compact" | "icon";
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandLogo({
  variant = "full",
  size = "md",
  className,
}: BrandLogoProps) {
  const uid = useId();
  const topLightId = `tg-top-l-${uid}`;
  const botLightId = `tg-bot-l-${uid}`;
  const topDarkId = `tg-top-d-${uid}`;
  const botDarkId = `tg-bot-d-${uid}`;

  const iconDim =
    size === "lg"
      ? "h-10 w-10"
      : size === "sm"
      ? "h-7 w-7"
      : "h-8 w-8";

  const wordmarkClass =
    size === "lg"
      ? "text-[23px]"
      : size === "sm"
      ? "text-[16px]"
      : "text-[18.5px]";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 select-none shrink-0",
        className
      )}
    >
      {/* Light-mode adaptive Interlock Flow mark */}
      <svg
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className={cn(iconDim, "shrink-0 dark:hidden")}
      >
        <defs>
          <linearGradient id={topLightId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--brand-top-start, #DD8347)" }} />
            <stop offset="100%" style={{ stopColor: "var(--brand-top-end, #B55E27)" }} />
          </linearGradient>
          <linearGradient id={botLightId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--brand-bot-start, #964518)" }} />
            <stop offset="100%" style={{ stopColor: "var(--brand-bot-end, #6A2E0E)" }} />
          </linearGradient>
        </defs>
        <path
          d="M9 17C9 11.48 13.48 7 19 7H30C32.21 7 34 8.79 34 11V14C34 16.21 32.21 18 30 18H20V28C20 30.21 18.21 32 16 32H13C10.79 32 9 30.21 9 28V17Z"
          fill={`url(#${topLightId})`}
        />
        <path
          d="M39 31C39 36.52 34.52 41 29 41H18C15.79 41 14 39.21 14 37V34C14 31.79 15.79 30 18 30H28V20C28 17.79 29.79 16 32 16H35C37.21 16 39 17.79 39 20V31Z"
          fill={`url(#${botLightId})`}
        />
      </svg>

      {/* Dark-mode adaptive Interlock Flow mark */}
      <svg
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className={cn(iconDim, "hidden shrink-0 dark:block")}
      >
        <defs>
          <linearGradient id={topDarkId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--brand-dark-top-start, #FADEC4)" }} />
            <stop offset="100%" style={{ stopColor: "var(--brand-dark-top-end, #D47A3E)" }} />
          </linearGradient>
          <linearGradient id={botDarkId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--brand-dark-bot-start, #B8612A)" }} />
            <stop offset="100%" style={{ stopColor: "var(--brand-dark-bot-end, #7E3711)" }} />
          </linearGradient>
        </defs>
        <path
          d="M9 17C9 11.48 13.48 7 19 7H30C32.21 7 34 8.79 34 11V14C34 16.21 32.21 18 30 18H20V28C20 30.21 18.21 32 16 32H13C10.79 32 9 30.21 9 28V17Z"
          fill={`url(#${topDarkId})`}
        />
        <path
          d="M39 31C39 36.52 34.52 41 29 41H18C15.79 41 14 39.21 14 37V34C14 31.79 15.79 30 18 30H28V20C28 17.79 29.79 16 32 16H35C37.21 16 39 17.79 39 20V31Z"
          fill={`url(#${botDarkId})`}
        />
      </svg>

      {variant !== "icon" && (
        <span
          className={cn(
            "font-semibold leading-none tracking-[-0.03em] text-[#181B22] dark:text-[#F4F6FA]",
            wordmarkClass
          )}
        >
          Taskquay
        </span>
      )}
    </span>
  );
}
