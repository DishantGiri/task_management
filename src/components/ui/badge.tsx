import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-4 transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#FBF2EC] text-[#9A4D1D] dark:border-[#E29763]/25 dark:bg-[#E29763]/[0.14] dark:text-[#F0B489]",
        secondary:
          "border-[#EAECF0] bg-[#F7F8FA] text-[#4B5563] dark:border-white/[0.08] dark:bg-[#191B21] dark:text-[#ADB3BF]",
        destructive: "border-red-200 bg-red-50 text-red-700",
        outline:
          "border-[#EAECF0] bg-white text-[#4B5563] dark:border-white/[0.09] dark:bg-[#14161A] dark:text-[#ADB3BF]",
        success: "border-emerald-200 bg-emerald-50 text-emerald-700",
        warning: "border-amber-200 bg-amber-50 text-amber-700",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
