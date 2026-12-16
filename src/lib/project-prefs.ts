"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

interface ProjectPrefs {
  pinned: string[];
  hidden: string[];
}

const EMPTY_PREFS: ProjectPrefs = { pinned: [], hidden: [] };
const PREFS_EVENT = "taskquay:project-prefs-changed";

function storageKey(userId: string) {
  return `taskquay:project-prefs:${userId}`;
}

function readPrefs(userId: string): ProjectPrefs {
  if (typeof window === "undefined" || !userId) return EMPTY_PREFS;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return EMPTY_PREFS;
    const parsed = JSON.parse(raw) as Partial<ProjectPrefs>;
    return {
      pinned: Array.isArray(parsed.pinned)
        ? parsed.pinned.filter((x): x is string => typeof x === "string")
        : [],
      hidden: Array.isArray(parsed.hidden)
        ? parsed.hidden.filter((x): x is string => typeof x === "string")
        : [],
    };
  } catch {
    return EMPTY_PREFS;
  }
}

function writePrefs(userId: string, prefs: ProjectPrefs) {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(prefs));
    window.dispatchEvent(
      new CustomEvent(PREFS_EVENT, { detail: { userId, prefs } })
    );
  } catch {
    // ignore quota / private mode errors
  }
}

export function useProjectPrefs(userId: string) {
  const [prefs, setPrefs] = useState<ProjectPrefs>(EMPTY_PREFS);

  useEffect(() => {
    setPrefs(readPrefs(userId));

    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<{ userId?: string; prefs?: ProjectPrefs }>)
        .detail;
      if (detail?.userId === userId && detail.prefs) {
        setPrefs(detail.prefs);
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey(userId)) {
        setPrefs(readPrefs(userId));
      }
    };

    window.addEventListener(PREFS_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(PREFS_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, [userId]);

  const pinnedSet = useMemo(() => new Set(prefs.pinned), [prefs.pinned]);
  const hiddenSet = useMemo(() => new Set(prefs.hidden), [prefs.hidden]);

  const togglePin = useCallback(
    (projectId: string) => {
      const current = readPrefs(userId);
      const isAlreadyPinned = current.pinned.includes(projectId);
      const next: ProjectPrefs = {
        pinned: isAlreadyPinned
          ? current.pinned.filter((id) => id !== projectId)
          : [projectId, ...current.pinned],
        // Pinning a hidden project automatically unhides it
        hidden: isAlreadyPinned
          ? current.hidden
          : current.hidden.filter((id) => id !== projectId),
      };
      setPrefs(next);
      writePrefs(userId, next);
      return !isAlreadyPinned;
    },
    [userId]
  );

  const toggleHide = useCallback(
    (projectId: string) => {
      const current = readPrefs(userId);
      const isAlreadyHidden = current.hidden.includes(projectId);
      const next: ProjectPrefs = {
        // Hiding a pinned project automatically unpins it
        pinned: isAlreadyHidden
          ? current.pinned
          : current.pinned.filter((id) => id !== projectId),
        hidden: isAlreadyHidden
          ? current.hidden.filter((id) => id !== projectId)
          : [projectId, ...current.hidden],
      };
      setPrefs(next);
      writePrefs(userId, next);
      return !isAlreadyHidden;
    },
    [userId]
  );

  const isPinned = useCallback(
    (projectId: string) => pinnedSet.has(projectId),
    [pinnedSet]
  );

  const isHidden = useCallback(
    (projectId: string) => hiddenSet.has(projectId),
    [hiddenSet]
  );

  return {
    pinnedIds: prefs.pinned,
    hiddenIds: prefs.hidden,
    isPinned,
    isHidden,
    togglePin,
    toggleHide,
  };
}
