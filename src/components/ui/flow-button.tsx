"use client";

import { ArrowRight } from "@/components/icons";
import { cn } from "@/lib/utils";

export function FlowButton({
  text = "Back to Dashboard",
  className,
  onClick,
}: {
  text?: string;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative inline-flex items-center gap-1 overflow-hidden rounded-[100px] border-[1.5px] border-[#B55E27]/40 bg-transparent px-8 py-3 text-sm font-semibold text-[#20232B] cursor-pointer transition-all duration-[600ms] ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-transparent hover:text-white hover:rounded-[12px] active:scale-[0.95]",
        className
      )}
    >
      {/* Left arrow */}
      <ArrowRight className="absolute w-4 h-4 left-[-25%] stroke-[#20232B] fill-none z-[9] group-hover:left-4 group-hover:stroke-white transition-all duration-[800ms] ease-[cubic-bezier(0.34,1.56,0.64,1)]" />

      {/* Text */}
      <span className="relative z-[1] -translate-x-3 group-hover:translate-x-3 transition-all duration-[800ms] ease-out">
        {text}
      </span>

      {/* Expanding circle */}
      <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 bg-[#B55E27] rounded-[50%] opacity-0 group-hover:w-[240px] group-hover:h-[240px] group-hover:opacity-100 transition-all duration-[800ms] ease-[cubic-bezier(0.19,1,0.22,1)]" />

      {/* Right arrow */}
      <ArrowRight className="absolute w-4 h-4 right-4 stroke-[#20232B] fill-none z-[9] group-hover:right-[-25%] group-hover:stroke-white transition-all duration-[800ms] ease-[cubic-bezier(0.34,1.56,0.64,1)]" />
    </button>
  );
}
