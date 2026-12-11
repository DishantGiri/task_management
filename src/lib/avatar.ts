/**
 * DiceBear v9 deterministic avatar utilities.
 * Used automatically whenever a user has no custom Google profile picture
 * (or their remote image fails to load), in Settings, and for chat group presets.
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

/** 10 curated, distinct DiceBear v9 preset avatars designed for group chats */
export const GROUP_DICEBEAR_AVATARS: readonly { id: string; url: string }[] = [
  {
    id: "grp-1",
    url: "https://api.dicebear.com/9.x/shapes/svg?seed=AuroraSquad&backgroundColor=f3e3d3,dbeafe",
  },
  {
    id: "grp-2",
    url: "https://api.dicebear.com/9.x/shapes/svg?seed=CopperCrew&backgroundColor=fde6c4,e2e8f0",
  },
  {
    id: "grp-3",
    url: "https://api.dicebear.com/9.x/rings/svg?seed=OrbitTeam&backgroundColor=1e293b",
  },
  {
    id: "grp-4",
    url: "https://api.dicebear.com/9.x/glass/svg?seed=PrismStudio",
  },
  {
    id: "grp-5",
    url: "https://api.dicebear.com/9.x/glass/svg?seed=AmberPulse",
  },
  {
    id: "grp-6",
    url: "https://api.dicebear.com/9.x/identicon/svg?seed=BuildGuild&backgroundColor=f3e3d3",
  },
  {
    id: "grp-7",
    url: "https://api.dicebear.com/9.x/icons/svg?seed=RocketLaunch&backgroundColor=dbeafe",
  },
  {
    id: "grp-8",
    url: "https://api.dicebear.com/9.x/bottts-neutral/svg?seed=ShipSquad&backgroundColor=d1fae5",
  },
  {
    id: "grp-9",
    url: "https://api.dicebear.com/9.x/thumbs/svg?seed=DesignSync&backgroundColor=fef3c7",
  },
  {
    id: "grp-10",
    url: "https://api.dicebear.com/9.x/fun-emoji/svg?seed=CoffeeClub&backgroundColor=f1e8e6",
  },
] as const;

const LOCAL_GROUP_AVATAR_RE =
  /^\/api\/chat\/avatars\/[a-f0-9-]+\.(?:jpg|jpeg|png|webp|gif)$/i;

export function isValidGroupAvatarUrl(url: string): boolean {
  if (LOCAL_GROUP_AVATAR_RE.test(url)) return true;
  if (url.startsWith("https://api.dicebear.com/9.x/")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}
