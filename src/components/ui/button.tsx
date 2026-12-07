import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/40 dark:focus-visible:ring-[#E29763]/40 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[#B55E27] text-white shadow-subtle hover:bg-[#9E4F1E] dark:border dark:border-[#E29763]/35 dark:bg-[#E29763]/[0.15] dark:text-[#F0B489] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_8px_20px_-8px_rgba(0,0,0,0.75)] dark:hover:bg-[#E29763]/[0.23] dark:hover:border-[#E29763]/55 dark:hover:text-[#FAD0AE]",
        destructive:
          "bg-[#DC2626] text-white shadow-subtle hover:bg-[#B91C1C] dark:border dark:border-red-500/35 dark:bg-red-500/15 dark:text-red-300 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] dark:hover:bg-red-500/25 dark:hover:border-red-400/50",
        outline:
          "border border-[#EAECF0] bg-white text-[#20232B] shadow-subtle hover:bg-[#F7F8FA] hover:border-[#D5D9E2] dark:border-white/[0.09] dark:bg-[#15171C] dark:text-[#E6E8EE] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_6px_16px_-8px_rgba(0,0,0,0.65)] dark:hover:bg-[#1C1F26] dark:hover:border-white/[0.15]",
        secondary:
          "bg-[#F3F4F6] text-[#20232B] hover:bg-[#E5E7EB] dark:border dark:border-white/[0.07] dark:bg-[#191B21] dark:text-[#E2E5EC] dark:hover:bg-[#22252D]",
        ghost:
          "text-[#737987] hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:bg-white/[0.06] dark:hover:text-[#ECEEF2]",
        link: "text-[#B55E27] dark:text-[#E8A677] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 rounded-full px-4 text-xs",
        lg: "h-11 rounded-full px-7 text-base",
        icon: "h-9 w-9 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
