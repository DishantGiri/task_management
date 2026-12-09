"use client";

import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cn, getInitials } from "@/lib/utils";
import { getDiceBearAvatarUrl } from "@/lib/avatar";

const Avatar = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex h-8 w-8 shrink-0 overflow-hidden rounded-full border border-[#EAECF0] dark:border-white/[0.10]",
      className
    )}
    {...props}
  />
));
Avatar.displayName = AvatarPrimitive.Root.displayName;

const AvatarImage = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Image>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Image>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Image
    ref={ref}
    referrerPolicy="no-referrer"
    className={cn("aspect-square h-full w-full object-cover", className)}
    {...props}
  />
));
AvatarImage.displayName = AvatarPrimitive.Image.displayName;

const AvatarFallback = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Fallback>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Fallback
    ref={ref}
    className={cn(
      "flex h-full w-full items-center justify-center rounded-full bg-[#FBF2EC] text-[11px] font-semibold text-[#9E4F1E]",
      className
    )}
    {...props}
  />
));
AvatarFallback.displayName = AvatarPrimitive.Fallback.displayName;

function UserAvatar({
  name,
  avatarUrl,
  seed,
  size = "sm",
  className,
}: {
  name: string;
  avatarUrl?: string | null;
  seed?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const cleanedUrl = avatarUrl?.trim() || null;
  const [primaryFailed, setPrimaryFailed] = React.useState(false);

  React.useEffect(() => {
    setPrimaryFailed(false);
  }, [cleanedUrl]);

  const diceBearUrl = React.useMemo(
    () => getDiceBearAvatarUrl(seed || name || "Taskquay"),
    [seed, name]
  );

  const effectiveSrc = cleanedUrl && !primaryFailed ? cleanedUrl : diceBearUrl;

  const sizeClass = {
    xs: "h-5 w-5 text-[9px]",
    sm: "h-6 w-6 text-[10px]",
    md: "h-8 w-8 text-[11px]",
    lg: "h-10 w-10 text-xs",
  }[size];

  return (
    <Avatar className={cn(sizeClass, className)}>
      <AvatarImage
        src={effectiveSrc}
        alt={name}
        onLoadingStatusChange={(status) => {
          if (status === "error" && cleanedUrl && !primaryFailed) {
            setPrimaryFailed(true);
          }
        }}
      />
      <AvatarFallback className={size === "xs" ? "text-[9px]" : undefined}>
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

export { Avatar, AvatarImage, AvatarFallback, UserAvatar };
