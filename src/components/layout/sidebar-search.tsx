"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { Search, X } from "@/components/icons";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export interface SearchResults {
  tasks: {
    id: string;
    taskKey: string;
    title: string;
    status: string;
    project: { name: string; color: string };
    matchType?: "exact" | "prefix" | "fuzzy" | "phonetic" | null;
  }[];
  projects: {
    id: string;
    code: string;
    name: string;
    color: string;
    matchType?: "exact" | "prefix" | "fuzzy" | "phonetic" | null;
  }[];
  people: {
    id: string;
    name: string;
    email: string;
    designation: string | null;
    matchType?: "exact" | "prefix" | "fuzzy" | "phonetic" | null;
  }[];
  engine?: "elasticsearch" | "phonetic-local";
}

export function syncSearchQueryParam(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (typeof window === "undefined") {
    return trimmed;
  }

  const url = new URL(window.location.href);
  if (trimmed) {
    url.searchParams.set("search", trimmed);
  } else {
    url.searchParams.delete("search");
  }

  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl !== currentUrl) {
    window.history.replaceState(window.history.state, "", nextUrl);
  }

  return trimmed;
}

export function SearchQueryParamSync({
  onUrlSearchChange,
}: {
  onUrlSearchChange: (value: string) => void;
}) {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("search") ?? "";

  useEffect(() => {
    onUrlSearchChange(urlSearch);
  }, [urlSearch, onUrlSearchChange]);

  return null;
}

interface SidebarSearchProps {
  isMobile: boolean;
  collapsed: boolean;
  onExpandSidebar: () => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onClearSearch: () => void;
  searchResults: SearchResults | null;
  isSearching: boolean;
  searchOpen: boolean;
  onSearchOpenChange: (open: boolean) => void;
  onSelectResult: (href: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  portalDropdownRef?: RefObject<HTMLDivElement | null>;
  containerRef?: RefObject<HTMLDivElement | null>;
}

function MatchTypeBadge({
  matchType,
}: {
  matchType?: "exact" | "prefix" | "fuzzy" | "phonetic" | null;
}) {
  if (matchType !== "phonetic" && matchType !== "fuzzy") {
    return null;
  }

  return (
    <span className="shrink-0 rounded bg-[#FBF2EC] px-1.5 py-0.5 text-[9.5px] font-medium text-[#9E4F1E] dark:bg-[#E29763]/15 dark:text-[#F0B489]">
      {matchType === "phonetic" ? "Phonetic" : "Fuzzy"}
    </span>
  );
}

export function SidebarSearch({
  isMobile,
  collapsed,
  onExpandSidebar,
  searchQuery,
  onSearchQueryChange,
  onClearSearch,
  searchResults,
  isSearching,
  searchOpen,
  onSearchOpenChange,
  onSelectResult,
  inputRef,
  portalDropdownRef,
  containerRef,
}: SidebarSearchProps) {
  const localContainerRef = useRef<HTMLDivElement>(null);
  const localInputRef = useRef<HTMLInputElement>(null);
  const resolvedContainerRef = containerRef ?? localContainerRef;
  const resolvedInputRef = inputRef ?? localInputRef;

  const [portalCoords, setPortalCoords] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const updatePortalPosition = useCallback(() => {
    if (isMobile || collapsed || !resolvedContainerRef.current) return;
    const rect = resolvedContainerRef.current.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    const left = Math.max(8, Math.round(rect.left));
    const top = Math.round(rect.bottom + 8);
    const width = Math.min(420, Math.max(240, window.innerWidth - left - 16));
    setPortalCoords({ top, left, width });
  }, [collapsed, isMobile, resolvedContainerRef]);

  const shouldShowDropdown =
    searchOpen && (isSearching || searchResults !== null);

  useLayoutEffect(() => {
    if (!shouldShowDropdown || isMobile || collapsed) {
      return;
    }
    updatePortalPosition();
  }, [shouldShowDropdown, isMobile, collapsed, updatePortalPosition]);

  useEffect(() => {
    if (!shouldShowDropdown || isMobile || collapsed) {
      return;
    }

    const handleReposition = () => updatePortalPosition();
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [shouldShowDropdown, isMobile, collapsed, updatePortalPosition]);

  if (collapsed && !isMobile) {
    return (
      <div className="px-2.5 pt-3 flex justify-center">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Search"
              onClick={onExpandSidebar}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#737987] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B93A3] dark:hover:bg-white/[0.06] dark:hover:text-white"
            >
              <Search className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Search (⌘K)</TooltipContent>
        </Tooltip>
      </div>
    );
  }

  const hasResults =
    searchResults !== null &&
    (searchResults.tasks.length > 0 ||
      searchResults.projects.length > 0 ||
      searchResults.people.length > 0);

  const dropdownBody = (
    <>
      {isSearching && !searchResults ? (
        <p className="px-2 py-3 text-center text-xs text-[#737987] dark:text-[#8B93A3]">
          Searching...
        </p>
      ) : searchResults && !hasResults ? (
        <p className="px-2 py-3 text-center text-xs text-[#737987] dark:text-[#8B93A3] break-words">
          No matches for &ldquo;{searchQuery}&rdquo;
        </p>
      ) : searchResults ? (
        <>
          {searchResults.tasks.length > 0 && (
            <div>
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                Tasks
              </p>
              {searchResults.tasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectResult(`/tasks?taskId=${t.id}`)}
                  className={cn(
                    "flex w-full rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[#F7F8FA] dark:hover:bg-white/[0.06]",
                    isMobile
                      ? "flex-col gap-0.5"
                      : "items-center gap-2",
                  )}
                >
                  {isMobile ? (
                    <>
                      <span className="flex w-full items-center gap-1.5 min-w-0">
                        <span className="min-w-0 flex-1 truncate font-medium text-[#20232B] dark:text-[#ECEEF2]">
                          {t.title}
                        </span>
                        <MatchTypeBadge matchType={t.matchType} />
                      </span>
                      <span className="flex w-full items-center justify-between gap-2 text-[10.5px] text-[#737987] dark:text-[#8B93A3]">
                        <span className="font-mono shrink-0">{t.taskKey}</span>
                        <span className="truncate">{t.project.name}</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-mono text-[11px] text-[#737987] dark:text-[#8B93A3] shrink-0">
                        {t.taskKey}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-[#20232B] dark:text-[#ECEEF2]">
                        {t.title}
                      </span>
                      <MatchTypeBadge matchType={t.matchType} />
                      <span className="max-w-[115px] shrink-0 truncate text-[10px] text-[#737987] dark:text-[#8B93A3]">
                        {t.project.name}
                      </span>
                    </>
                  )}
                </button>
              ))}
            </div>
          )}

          {searchResults.projects.length > 0 && (
            <div>
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                Projects
              </p>
              {searchResults.projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectResult(`/projects/${p.id}`)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[#F7F8FA] dark:hover:bg-white/[0.06]"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="min-w-0 flex-1 truncate font-medium text-[#20232B] dark:text-[#ECEEF2]">
                    {p.name}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-[#9CA3AF]">
                    {p.code}
                  </span>
                  <MatchTypeBadge matchType={p.matchType} />
                </button>
              ))}
            </div>
          )}

          {searchResults.people.length > 0 && (
            <div>
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                Team
              </p>
              {searchResults.people.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  onClick={() =>
                    onSelectResult(`/team?q=${encodeURIComponent(person.name)}`)
                  }
                  className={cn(
                    "flex w-full rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[#F7F8FA] dark:hover:bg-white/[0.06]",
                    isMobile
                      ? "flex-col gap-0.5"
                      : "items-center justify-between gap-2",
                  )}
                >
                  <span className="min-w-0 flex items-center gap-1.5 font-medium text-[#20232B] dark:text-[#ECEEF2]">
                    <span className="truncate">{person.name}</span>
                    <MatchTypeBadge matchType={person.matchType} />
                  </span>
                  <span
                    className={cn(
                      "truncate text-[11px] text-[#737987] dark:text-[#8B93A3]",
                      !isMobile && "max-w-[160px] shrink-0",
                    )}
                  >
                    {person.designation || person.email}
                  </span>
                </button>
              ))}
            </div>
          )}

          {searchResults.engine && (
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#EAECF0] px-2 pt-1.5 text-[10px] text-[#9CA3AF] dark:border-white/[0.08]">
              <span className="truncate">
                {searchResults.engine === "elasticsearch"
                  ? "Elasticsearch + Phonetic"
                  : "Phonetic & Fuzzy Search"}
              </span>
              <span className="shrink-0">Typo-tolerant</span>
            </div>
          )}
        </>
      ) : null}
    </>
  );

  return (
    <div className="px-2.5 pt-3">
      <div ref={resolvedContainerRef} className="relative w-full">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
        <input
          ref={resolvedInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          onFocus={() => {
            if (searchResults || searchQuery.trim().length >= 2) {
              onSearchOpenChange(true);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              onSearchOpenChange(false);
              resolvedInputRef.current?.blur();
            }
          }}
          placeholder="Search"
          aria-label="Global search"
          className="h-9 w-full rounded-lg border border-transparent bg-[#F3F4F6] pl-9 pr-11 text-[12.5px] text-[#20232B] placeholder:text-[#8B919E] transition-colors hover:bg-[#ECEEF2] focus:border-[#B55E27] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#B55E27]/15 dark:bg-white/[0.04] dark:text-[#ECEEF2] dark:hover:bg-white/[0.06] dark:focus:border-[#E29763]/55 dark:focus:bg-white/[0.05] dark:focus:ring-[#E29763]/20"
        />

        {searchQuery.length > 0 ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              onClearSearch();
              resolvedInputRef.current?.focus();
            }}
            className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-[#8B919E] transition-colors hover:bg-[#E5E7EB] hover:text-[#20232B] dark:text-[#8B93A3] dark:hover:bg-white/[0.1] dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : !isMobile ? (
          <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 font-sans text-[10.5px] font-medium text-[#A3A9B5] dark:text-[#5D6370] sm:inline-block">
            ⌘K
          </kbd>
        ) : null}

        {isMobile && shouldShowDropdown && (
          <div className="dm-card absolute left-0 right-0 top-11 z-50 w-full max-h-[min(60vh,420px)] overflow-y-auto overscroll-contain rounded-2xl border border-[#EAECF0] bg-white p-2 shadow-xl space-y-2 dark:border-white/[0.08]">
            {dropdownBody}
          </div>
        )}

        {!isMobile &&
          shouldShowDropdown &&
          portalCoords &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              ref={portalDropdownRef}
              style={{
                top: portalCoords.top,
                left: portalCoords.left,
                width: portalCoords.width,
              }}
              className="dm-card fixed z-[60] max-h-[min(70vh,480px)] overflow-y-auto overscroll-contain rounded-2xl border border-[#EAECF0] bg-white p-2 shadow-xl space-y-2 dark:border-white/[0.08]"
            >
              {dropdownBody}
            </div>,
            document.body,
          )}
      </div>
    </div>
  );
}
