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
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand-logo.png"
        alt="Taskquay"
        width={40}
        height={40}
        className={cn("brand-logo-copper", iconDim, "shrink-0 object-contain")}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand-logo-classic.png"
        alt="Taskquay"
        width={40}
        height={40}
        className={cn("brand-logo-classic", iconDim, "shrink-0 object-contain")}
      />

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
