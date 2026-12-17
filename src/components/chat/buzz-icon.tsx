"use client";

import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * Theme-adaptive Buzz comic icon:
 * - Copper Obsidian theme -> /buzz-comic.svg
 * - Classic Blue theme    -> /buzz-comic-classic.svg
 * Switched via CSS (.brand-logo-copper / .brand-logo-classic) with zero flicker.
 */
export function BuzzIcon({
  className,
  style,
  alt = "",
  decorative = true,
}: {
  className?: string;
  style?: CSSProperties;
  alt?: string;
  decorative?: boolean;
}) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/buzz-comic.svg"
        alt={decorative ? "" : alt}
        aria-hidden={decorative ? true : undefined}
        className={cn("brand-logo-copper shrink-0 object-contain", className)}
        style={style}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/buzz-comic-classic.svg"
        alt={decorative ? "" : alt}
        aria-hidden={decorative ? true : undefined}
        className={cn("brand-logo-classic shrink-0 object-contain", className)}
        style={style}
      />
    </>
  );
}
