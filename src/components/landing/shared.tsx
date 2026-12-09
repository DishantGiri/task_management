"use client";

import { useReducedMotion } from "framer-motion";

export const LOGIN_HREF = "/login";

/** Two halves of the Taskquay interlock mark, exported separately so they can move apart. */
export const MARK_TOP =
  "M9 17C9 11.48 13.48 7 19 7H30C32.21 7 34 8.79 34 11V14C34 16.21 32.21 18 30 18H20V28C20 30.21 18.21 32 16 32H13C10.79 32 9 30.21 9 28V17Z";
export const MARK_BOTTOM =
  "M39 31C39 36.52 34.52 41 29 41H18C15.79 41 14 39.21 14 37V34C14 31.79 15.79 30 18 30H28V20C28 17.79 29.79 16 32 16H35C37.21 16 39 17.79 39 20V31Z";

export const PEOPLE = {
  ananya: { initials: "AR", name: "Ananya Rao", color: "#B55E27" },
  dev: { initials: "DK", name: "Dev Kapoor", color: "#4E6E8E" },
  meera: { initials: "MS", name: "Meera Shah", color: "#6F7F4A" },
  rohan: { initials: "RV", name: "Rohan Verma", color: "#8A5A83" },
  sara: { initials: "SJ", name: "Sara Joseph", color: "#3F7A73" },
} as const;

export type PersonKey = keyof typeof PEOPLE;

export function Avatar({
  who,
  size = 24,
  ring = false,
}: {
  who: PersonKey;
  size?: number;
  ring?: boolean;
}) {
  const p = PEOPLE[who];
  return (
    <span
      className="tg-avatar"
      title={p.name}
      style={{
        width: size,
        height: size,
        background: p.color,
        fontSize: Math.max(9, size * 0.38),
        boxShadow: ring ? "0 0 0 2px var(--l-surface)" : undefined,
      }}
      aria-hidden="true"
    >
      {p.initials}
    </span>
  );
}

/**
 * True when the visitor prefers reduced motion. Scroll-linked sections fall back to
 * static layouts; framer's MotionConfig handles the rest.
 */
export function useCalm() {
  return useReducedMotion() ?? false;
}

export function SectionHeading({
  id,
  index,
  title,
  lede,
  className,
}: {
  id?: string;
  index: string;
  title: React.ReactNode;
  lede?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="tg-mono tg-copper mb-4" aria-hidden="true">
        {index}
      </p>
      <h2 id={id} className="tg-h2">
        {title}
      </h2>
      {lede ? <p className="tg-lede mt-5">{lede}</p> : null}
    </div>
  );
}
