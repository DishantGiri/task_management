"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

/**
 * Open-air, borderless Apple-inspired empty state.
 * Replaces heavy dashed rectangles with a floating dark-morphic icon medallion
 * and calm hierarchy directly on the canvas.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      data-kubai-trigger
      className={cn(
        "relative flex flex-col items-center justify-center overflow-hidden px-6 text-center",
        compact ? "py-12" : "py-20",
        className
      )}
    >
      {/* Subtle warm ambient pool behind medallion (non-neon) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-36 w-36 rounded-full bg-[#B55E27]/[0.06] dark:bg-[#E29763]/[0.07] blur-3xl"
      />

      {/* Sculpted dark-morphic circular medallion */}
      <div className="dm-card relative mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#EAECF0] bg-white shadow-card">
        {icon}
      </div>

      <p className="relative text-[15px] font-semibold tracking-tight text-[#20232B]">
        {title}
      </p>

      {description && (
        <p className="relative mt-1.5 max-w-sm text-[13px] leading-relaxed text-[#737987]">
          {description}
        </p>
      )}

      {action && <div className="relative mt-5">{action}</div>}
    </div>
  );
}
