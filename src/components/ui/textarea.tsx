import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "dm-well flex min-h-[80px] w-full rounded-[22px] border border-[#E2E6EE] bg-white px-4 py-3 text-[13px] text-[#20232B] shadow-subtle placeholder:text-[#9CA3AF] focus-visible:outline-none focus-visible:border-[#B55E27] dark:focus-visible:border-[#E29763]/60 focus-visible:ring-2 focus-visible:ring-[#B55E27]/15 dark:focus-visible:ring-[#E29763]/20 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };
