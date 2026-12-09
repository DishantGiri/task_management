/**
 * DiceBear v9 deterministic avatar utilities.
 * Used automatically whenever a user has no custom Google profile picture
 * (or their remote image fails to load), and in the Settings avatar picker.
 */

export const DICEBEAR_STYLES = [
  { id: "notionists", label: "Notionists" },
  { id: "lorelei", label: "Lorelei" },
  { id: "micah", label: "Micah" },
  { id: "adventurer", label: "Adventurer" },
  { id: "avataaars", label: "Avataaars" },
  { id: "thumbs", label: "Thumbs" },
  { id: "bottts-neutral", label: "Bottts" },
] as const;

export type DiceBearStyle = (typeof DICEBEAR_STYLES)[number]["id"];

export const DEFAULT_DICEBEAR_STYLE: DiceBearStyle = "notionists";

/** Soft, calm, non-neon background tints tuned for both Obsidian Dark and Ceramic Light modes */
const DICEBEAR_BACKGROUNDS = "f3e3d3,e2e8f0,dbeafe,fef3c7,d1fae5,f1e8e6";

export function getDiceBearAvatarUrl(
  seed: string,
  style: DiceBearStyle = DEFAULT_DICEBEAR_STYLE
): string {
  const normalizedSeed = seed.trim() || "Taskquay";
  return `https://api.dicebear.com/9.x/${style}/svg?seed=${encodeURIComponent(
    normalizedSeed
  )}&backgroundColor=${DICEBEAR_BACKGROUNDS}&radius=50`;
}

export function getDiceBearProjectIconUrl(
  seed: string,
  color?: string | null
): string {
  const normalizedSeed = seed.trim() || "Project";
  const hex = (color || "").replace(/^#/, "");
  const bgParam = /^[0-9a-fA-F]{6}$/.test(hex) ? hex : DICEBEAR_BACKGROUNDS;
  return `https://api.dicebear.com/9.x/shapes/svg?seed=${encodeURIComponent(
    normalizedSeed
  )}&backgroundColor=${bgParam}&radius=50`;
}

export function isDiceBearAvatarUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.startsWith("https://api.dicebear.com/");
}
