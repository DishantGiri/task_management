"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "@/components/icons";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const themes = [
  {
    key: "system",
    icon: Monitor,
    label: "System theme",
  },
  {
    key: "light",
    icon: Sun,
    label: "Light theme",
  },
  {
    key: "dark",
    icon: Moon,
    label: "Dark theme",
  },
] as const;

export type ThemeChoice = "light" | "dark" | "system";

export type ThemeOrigin = { x: number; y: number };

export type ThemeSwitcherProps = {
  value?: ThemeChoice;
  onChange?: (theme: ThemeChoice, origin?: ThemeOrigin) => void;
  defaultValue?: ThemeChoice;
  className?: string;
};

export const ThemeSwitcher = ({
  value,
  onChange,
  defaultValue = "system",
  className,
}: ThemeSwitcherProps) => {
  const [internalTheme, setInternalTheme] = useState<ThemeChoice>(defaultValue);
  const [mounted, setMounted] = useState(false);

  const isControlled = value !== undefined;
  const theme = isControlled ? value : internalTheme;

  const setTheme = (
    next: ThemeChoice,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const origin: ThemeOrigin = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    if (!isControlled) {
      setInternalTheme(next);
    }
    onChange?.(next, origin);
  };

  // Prevent hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div
        className={cn(
          "dm-well relative flex h-8 w-[80px] rounded-full bg-background p-1 border border-border",
          className
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        "dm-well relative flex h-8 items-center rounded-full bg-background p-1 border border-border",
        className
      )}
    >
      {themes.map(({ key, icon: Icon, label }) => {
        const isActive = theme === key;

        return (
          <button
            type="button"
            key={key}
            className="relative flex h-6 w-6 items-center justify-center rounded-full"
            onClick={(e) => setTheme(key, e)}
            aria-label={label}
            title={label}
          >
            {isActive && (
              <motion.div
                layoutId="activeTheme"
                className="dm-pill absolute inset-0 rounded-full bg-secondary border border-transparent"
                transition={{ type: "spring", duration: 0.45, bounce: 0.15 }}
              />
            )}
            <Icon
              className={cn(
                "relative z-10 h-3.5 w-3.5 transition-colors",
                isActive
                  ? "text-[#B55E27] dark:text-[#E8A677]"
                  : "text-muted-foreground"
              )}
            />
          </button>
        );
      })}
    </div>
  );
};
