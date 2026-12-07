import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "dm-well flex h-10 w-full rounded-full border border-[#E2E6EE] bg-white px-4 py-2 text-sm text-[#20232B] shadow-subtle transition-colors file:border-0 file:bg-transparent file:text-xs file:font-medium placeholder:text-[#9CA3AF] focus-visible:outline-none focus-visible:border-[#B55E27] dark:focus-visible:border-[#E29763]/60 focus-visible:ring-2 focus-visible:ring-[#B55E27]/15 dark:focus-visible:ring-[#E29763]/20 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
