"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookmarkCheck,
  Building2,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Inbox,
  LayeredBookmarkCheck,
  LayeredChartBar,
  LayeredFolder,
  LayeredBell,
  LayeredLayoutDashboard,
  LayeredListChecks,
  LayeredMessagesSquare,
  LayeredNewspaper,
  LayeredNotebookPen,
  LayeredSettings,
  LayeredStickyNote,
  LayeredTrophy,
  LayeredUsers,
  Layers,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  NotebookPen,
  Pin,
  Plus,
  Search,
  Settings,
  StickyNote,
  Users,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  getDesktopNotificationPermission,
  isDesktopNotifyEnabled,
  playNotificationChime,
  registerWebPushSubscription,
  isMeetingReminderNotification,
  showDesktopPopoutNotification,
} from "@/lib/notifications/desktop-notify";
import type { SessionUser } from "@/lib/permissions";
import type { ProjectSummary, TagSummary, UserSummary } from "@/types";
import { logoutAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/shared/badges";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  BarChart3 as LucideBarChart3,
  BookmarkCheck as LucideBookmarkCheck,
  FolderKanban as LucideFolderKanban,
  Inbox as LucideInbox,
  LayoutDashboard as LucideLayoutDashboard,
  Monitor,
  Moon,
  Sun,
  MessagesSquare as LucideMessagesSquare,
  Newspaper as LucideNewspaper,
  ListTodo as LucideListTodo,
  NotebookPen as LucideNotebookPen,
  Settings as LucideSettings,
  StickyNote as LucideStickyNote,
  Trophy as LucideTrophy,
  Users as LucideUsers,
  type LucideIcon,
} from "lucide-react";
import { CreateTaskDialog } from "@/components/tasks/create-task-dialog";
import { useTheme } from "@/components/shared/theme-provider";
import { HeaderClock } from "@/components/layout/header-clock";
import { useChat } from "@/components/chat/chat-provider";
import { ChatBubble } from "@/components/chat/chat-bubble";
import { BrandLogo } from "@/components/shared/brand-logo";
import { NotificationGate } from "@/components/shared/notification-gate";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
  actor: { id: string; name: string; avatarUrl: string | null } | null;
}

interface SearchResults {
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

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayeredLayoutDashboard;
  classicIcon: LucideIcon;
  iconColor: string;
  showBadge?: boolean;
  chatBadge?: boolean;
  matchPrefixes?: string[];
  roles?: ("ADMIN" | "MANAGER" | "EMPLOYEE")[];
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Workspace",
    items: [
      {
        label: "Overview",
        href: "/dashboard",
        icon: LayeredLayoutDashboard,
        classicIcon: LucideLayoutDashboard,
        iconColor: "text-[#3B7DD8] dark:text-[#5B9BF0]",
      },
      {
        label: "Projects",
        href: "/projects",
        icon: LayeredFolder,
        classicIcon: LucideFolderKanban,
        iconColor: "text-[#B55E27] dark:text-[#E0925C]",
      },
      {
        label: "Tasks",
        href: "/tasks",
        icon: LayeredListChecks,
        classicIcon: LucideListTodo,
        iconColor: "text-[#229A63] dark:text-[#34B87A]",
        matchPrefixes: ["/my-tasks", "/calendar"],
      },
      {
        label: "Notifications",
        href: "/inbox",
        icon: LayeredBell,
        classicIcon: LucideInbox,
        iconColor: "text-[#2D86A8] dark:text-[#4BA8CC]",
        showBadge: true,
      },
      {
        label: "Chat",
        href: "/chat",
        icon: LayeredMessagesSquare,
        classicIcon: LucideMessagesSquare,
        iconColor: "text-[#B55E27] dark:text-[#E29763]",
        chatBadge: true,
      },
      {
        label: "Social feed",
        href: "/feed",
        icon: LayeredNewspaper,
        classicIcon: LucideNewspaper,
        iconColor: "text-[#229A63] dark:text-[#34B87A]",
      },
    ],
  },
  {
    title: "Personal",
    items: [
      {
        label: "My To-Dos",
        href: "/personal-tasks",
        icon: LayeredBookmarkCheck,
        classicIcon: LucideBookmarkCheck,
        iconColor: "text-[#C27D1A] dark:text-[#E3A03E]",
      },
      {
        label: "Sticky Notes",
        href: "/sticky-notes",
        icon: LayeredStickyNote,
        classicIcon: LucideStickyNote,
        iconColor: "text-[#C86E2E] dark:text-[#E59254]",
      },
      {
        label: "Notes",
        href: "/notes",
        icon: LayeredNotebookPen,
        classicIcon: LucideNotebookPen,
        iconColor: "text-[#2A8C82] dark:text-[#44B3A8]",
      },
    ],
  },
  {
    title: "Organization",
    items: [
      {
        label: "Team",
        href: "/team",
        icon: LayeredUsers,
        classicIcon: LucideUsers,
        iconColor: "text-[#4673B8] dark:text-[#6694D8]",
        matchPrefixes: ["/departments"],
      },
      {
        label: "Leaderboard",
        href: "/leaderboard",
        icon: LayeredTrophy,
        classicIcon: LucideTrophy,
        iconColor: "text-[#C27D1A] dark:text-[#E5A93B]",
      },
      {
        label: "Reports",
        href: "/reports",
        icon: LayeredChartBar,
        classicIcon: LucideBarChart3,
        iconColor: "text-[#2D8F6F] dark:text-[#45B58E]",
        roles: ["ADMIN", "MANAGER"],
      },
      {
        label: "Settings",
        href: "/settings",
        icon: LayeredSettings,
        classicIcon: LucideSettings,
        iconColor: "text-[#586A84] dark:text-[#7E92B0]",
      },
    ],
  },
];

export function AppShell({
  user,
  initialUnreadCount,
  projects,
  pinnedNotes = [],
  users,
  tags,
  children,
}: {
  user: SessionUser;
  initialUnreadCount: number;
  projects: ProjectSummary[];
  pinnedNotes?: { id: string; title: string }[];
  users: UserSummary[];
  tags: TagSummary[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { uiTheme } = useTheme();
  const isClassicTheme = uiTheme === "classic";
  const isChatRoute = pathname === "/chat" || pathname.startsWith("/chat/");
  const [collapsed, setCollapsed] = useState(isChatRoute);
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const preChatCollapsedRef = useRef(false);
  const wasChatRouteRef = useRef(isChatRoute);

  // Smoothly auto-shrink the sidebar when entering full-screen /chat (not popup chat),
  // and restore the user's previous sidebar state when navigating away.
  // Defer by 2 animation frames so the incoming route finishes its initial mount
  // before the CSS width transition runs — preventing mid-animation pauses/jank.
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    if (isChatRoute && !wasChatRouteRef.current) {
      preChatCollapsedRef.current = collapsedRef.current;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setCollapsed(true);
        });
      });
    } else if (!isChatRoute && wasChatRouteRef.current) {
      const target = preChatCollapsedRef.current;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setCollapsed(target);
        });
      });
    }
    wasChatRouteRef.current = isChatRoute;
    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [isChatRoute]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [livePinnedNotes, setLivePinnedNotes] = useState(pinnedNotes);
  const { totalUnread: chatUnread } = useChat();

  useEffect(() => {
    setLivePinnedNotes(pinnedNotes);
  }, [pinnedNotes]);

  useEffect(() => {
    const onPinnedUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ id: string; title: string }[]>)
        .detail;
      if (Array.isArray(detail)) {
        setLivePinnedNotes(detail);
      }
    };
    window.addEventListener("meridian:pinned-notes-updated", onPinnedUpdated);
    return () =>
      window.removeEventListener(
        "meridian:pinned-notes-updated",
        onPinnedUpdated,
      );
  }, []);

  // Notifications state with near-real-time SSE + OS desktop popouts
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const baseTitleRef = useRef<string>("");

  // Global search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(
    null,
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const perm = getDesktopNotificationPermission();
    const enabled = isDesktopNotifyEnabled();
    if (perm === "granted" && enabled) {
      void registerWebPushSubscription();
    }
  }, []);

  // Reflect unread count in browser tab title so minimized/background tabs stand out
  useEffect(() => {
    if (typeof document === "undefined") return;
    const cleanCurrent = document.title.replace(/^\(\d+\)\s*/, "");
    if (!baseTitleRef.current || cleanCurrent !== baseTitleRef.current) {
      baseTitleRef.current = cleanCurrent || "Taskquay";
    }
    document.title =
      unreadCount > 0
        ? `(${unreadCount}) ${baseTitleRef.current}`
        : baseTitleRef.current;
  }, [unreadCount, pathname]);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      const incoming: NotificationItem[] = json.data || [];

      if (seenNotifIdsRef.current === null) {
        // First load: seed seen IDs without spamming old notifications
        seenNotifIdsRef.current = new Set(incoming.map((n) => n.id));
      } else {
        // Pokes have their own sound + alert (chat provider), so skip them here.
        const newlyArrived = incoming.filter(
          (n) =>
            !n.isRead &&
            n.type !== "POKE" &&
            !isMeetingReminderNotification(n) &&
            !seenNotifIdsRef.current!.has(n.id),
        );
        for (const n of incoming) {
          seenNotifIdsRef.current.add(n.id);
        }

        if (newlyArrived.length > 0) {
          playNotificationChime();
          for (const n of newlyArrived.slice(0, 3)) {
            const poppedDesktop = showDesktopPopoutNotification({
              id: n.id,
              title: n.title,
              body: n.message,
              onClick: () => {
                fetch("/api/notifications", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id: n.id }),
                }).catch(() => {});
                if (n.link) router.push(n.link);
              },
            });

            // Always show in-app popout toast when the tab is visible (or if desktop permission isn't granted)
            if (!document.hidden || !poppedDesktop) {
              toast(n.title, {
                description: n.message,
                duration: 6000,
                action: n.link
                  ? {
                      label: "Open",
                      onClick: () => {
                        fetch("/api/notifications", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: n.id }),
                        }).catch(() => {});
                        router.push(n.link!);
                      },
                    }
                  : undefined,
              });
            }
          }
        }
      }

      setNotifications(incoming);
      setUnreadCount(json.unreadCount ?? 0);
    } catch {
      // ignore transient network issues
    }
  }, [router]);

  // Real-time SSE stream for instant notification delivery (no background timer throttling)
  useEffect(() => {
    fetchNotifications();

    let es: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      es = new EventSource("/api/notifications/stream");
      es.addEventListener("notification", (event) => {
        try {
          const incoming = JSON.parse(
            (event as MessageEvent).data,
          ) as NotificationItem;
          if (!incoming?.id) return;
          if (!seenNotifIdsRef.current) {
            seenNotifIdsRef.current = new Set();
          }
          if (seenNotifIdsRef.current.has(incoming.id)) return;
          seenNotifIdsRef.current.add(incoming.id);

          setNotifications((prev) => [
            { ...incoming, actor: null },
            ...prev.filter((n) => n.id !== incoming.id),
          ]);
          setUnreadCount((c) => c + 1);
          if (incoming.type === "POKE" || isMeetingReminderNotification(incoming)) return;

          playNotificationChime();
          const poppedDesktop = showDesktopPopoutNotification({
            id: incoming.id,
            title: incoming.title,
            body: incoming.message,
            onClick: () => {
              fetch("/api/notifications", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: incoming.id }),
              }).catch(() => {});
              if (incoming.link) router.push(incoming.link);
            },
          });

          if (!document.hidden || !poppedDesktop) {
            toast(incoming.title, {
              description: incoming.message,
              duration: 6000,
              action: incoming.link
                ? {
                    label: "Open",
                    onClick: () => {
                      fetch("/api/notifications", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ id: incoming.id }),
                      }).catch(() => {});
                      router.push(incoming.link!);
                    },
                  }
                : undefined,
            });
          }
        } catch {
          // ignore malformed SSE payload
        }
      });
    }

    // Light 60s safety reconciliation + refetch on tab focus
    const interval = setInterval(fetchNotifications, 60000);
    const onFocusOrVisible = () => {
      if (!document.hidden) fetchNotifications();
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      es?.close();
      clearInterval(interval);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [fetchNotifications, router]);

  // Instant sync when notifications are read on the /inbox page
  useEffect(() => {
    const onNotifUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          unreadCount?: number;
          readId?: string;
          markAll?: boolean;
        }>
      ).detail;
      if (!detail) return;

      if (typeof detail.unreadCount === "number") {
        setUnreadCount(Math.max(0, detail.unreadCount));
      }
      if (detail.markAll) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      } else if (detail.readId) {
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === detail.readId ? { ...n, isRead: true } : n,
          ),
        );
      }
    };

    window.addEventListener("meridian:notifications-updated", onNotifUpdated);
    return () =>
      window.removeEventListener(
        "meridian:notifications-updated",
        onNotifUpdated,
      );
  }, []);

  // Warm the Next.js router cache for all primary sidebar routes
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const section of NAV_SECTIONS) {
        for (const item of section.items) {
          if (!item.roles || item.roles.includes(user.role)) {
            router.prefetch(item.href);
          }
        }
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [router, user.role]);

  // Keyboard shortcut Cmd+K / Ctrl+K for global search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCollapsed(false);
        setTimeout(
          () => searchInputRef.current?.focus(),
          collapsedRef.current ? 220 : 0,
        );
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data);
          setSearchOpen(true);
        }
      } catch {
        // ignore
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const canCreateTasks = user.role === "ADMIN" || user.role === "MANAGER";

  const renderSidebarNav = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white dark:bg-[#0D0E11]">
      {/* Brand Header */}
      <div
        className={cn(
          "flex h-[60px] items-center border-b border-[#EAECF0] px-4",
          collapsed && !isMobile ? "justify-center px-2" : "justify-between",
        )}
      >
        <Link
          href="/dashboard"
          className="flex items-center gap-2 min-w-0"
          onClick={() => isMobile && setMobileOpen(false)}
        >
          {collapsed && !isMobile ? (
            <BrandLogo variant="icon" size="sm" />
          ) : (
            <BrandLogo variant="full" size="md" />
          )}
        </Link>

        {!isMobile && !collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
            className="rounded-md p-1 text-[#737987] hover:bg-[#F3F4F6] hover:text-[#20232B] transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Global Search */}
      <div
        className={cn(
          "px-2.5 pt-3",
          collapsed && !isMobile && "flex justify-center",
        )}
      >
        {collapsed && !isMobile ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Search"
                onClick={() => {
                  setCollapsed(false);
                  setTimeout(() => searchInputRef.current?.focus(), 220);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#737987] transition-colors hover:bg-[#F3F4F6] hover:text-[#20232B] dark:text-[#8B93A3] dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <Search className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Search (⌘K)</TooltipContent>
          </Tooltip>
        ) : (
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchResults && setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
              placeholder="Search"
              className="h-9 w-full rounded-lg border border-transparent bg-[#F3F4F6] pl-9 pr-11 text-[12.5px] text-[#20232B] placeholder:text-[#8B919E] transition-colors hover:bg-[#ECEEF2] focus:border-[#B55E27] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#B55E27]/15 dark:bg-white/[0.04] dark:text-[#ECEEF2] dark:hover:bg-white/[0.06] dark:focus:border-[#E29763]/55 dark:focus:bg-white/[0.05] dark:focus:ring-[#E29763]/20"
            />
            <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 font-sans text-[10.5px] font-medium text-[#A3A9B5] dark:text-[#5D6370] sm:inline-block">
              ⌘K
            </kbd>

            {searchOpen && searchResults && (
              <div className="dm-card absolute left-0 top-11 z-50 w-[min(440px,calc(100vw-2rem))] rounded-[24px] border border-[#EAECF0] bg-white p-2.5 shadow-lg space-y-2">
                {searchResults.tasks.length === 0 &&
                searchResults.projects.length === 0 &&
                searchResults.people.length === 0 ? (
                  <p className="px-2 py-3 text-center text-xs text-[#737987]">
                    No matches for &ldquo;{searchQuery}&rdquo;
                  </p>
                ) : (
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
                            onMouseDown={() => {
                              setSearchQuery("");
                              setSearchOpen(false);
                              router.push(`/tasks?taskId=${t.id}`);
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[#F7F8FA]"
                          >
                            <span className="font-mono text-[11px] text-[#737987]">
                              {t.taskKey}
                            </span>
                            <span className="truncate flex-1 font-medium text-[#20232B]">
                              {t.title}
                            </span>
                            {(t.matchType === "phonetic" ||
                              t.matchType === "fuzzy") && (
                              <span className="rounded bg-[#FBF2EC] px-1.5 py-0.5 text-[9.5px] font-medium text-[#9E4F1E] shrink-0">
                                {t.matchType === "phonetic"
                                  ? "Phonetic"
                                  : "Fuzzy"}
                              </span>
                            )}
                            <span className="text-[10px] text-[#737987]">
                              {t.project.name}
                            </span>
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
                            onMouseDown={() => {
                              setSearchQuery("");
                              setSearchOpen(false);
                              router.push(`/projects/${p.id}`);
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[#F7F8FA]"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            <span className="font-medium text-[#20232B]">
                              {p.name}
                            </span>
                            <span className="font-mono text-[10px] text-[#9CA3AF]">
                              {p.code}
                            </span>
                            {(p.matchType === "phonetic" ||
                              p.matchType === "fuzzy") && (
                              <span className="ml-auto rounded bg-[#FBF2EC] px-1.5 py-0.5 text-[9.5px] font-medium text-[#9E4F1E] shrink-0">
                                {p.matchType === "phonetic"
                                  ? "Phonetic"
                                  : "Fuzzy"}
                              </span>
                            )}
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
                            onMouseDown={() => {
                              setSearchQuery("");
                              setSearchOpen(false);
                              router.push(
                                `/team?q=${encodeURIComponent(person.name)}`,
                              );
                            }}
                            className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-[#F7F8FA]"
                          >
                            <span className="flex items-center gap-1.5 font-medium text-[#20232B]">
                              {person.name}
                              {(person.matchType === "phonetic" ||
                                person.matchType === "fuzzy") && (
                                <span className="rounded bg-[#FBF2EC] px-1.5 py-0.5 text-[9.5px] font-medium text-[#9E4F1E]">
                                  {person.matchType === "phonetic"
                                    ? "Phonetic"
                                    : "Fuzzy"}
                                </span>
                              )}
                            </span>
                            <span className="text-[11px] text-[#737987]">
                              {person.designation || person.email}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.engine && (
                      <div className="mt-1.5 flex items-center justify-between border-t border-[#EAECF0] px-2 pt-1.5 text-[10px] text-[#9CA3AF]">
                        <span>
                          {searchResults.engine === "elasticsearch"
                            ? "Elasticsearch + Phonetic"
                            : "Phonetic & Fuzzy Search"}
                        </span>
                        <span>Typo-tolerant</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Navigation Links Grouped by Section */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_SECTIONS.map((section, sectionIdx) => {
          const visibleItems = section.items.filter(
            (item) => !item.roles || item.roles.includes(user.role),
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.title} className="space-y-0.5">
              {!collapsed || isMobile ? (
                <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  {section.title}
                </div>
              ) : sectionIdx > 0 ? (
                <div className="mx-2 my-1.5 h-px bg-[#EAECF0]" />
              ) : null}

              {visibleItems.map((item) => {
                const Icon = item.icon;
                const ClassicIcon = item.classicIcon;
                const badgeCount = item.showBadge
                  ? unreadCount
                  : item.chatBadge
                    ? chatUnread
                    : 0;
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/dashboard" &&
                    pathname.startsWith(`${item.href}/`)) ||
                  Boolean(
                    item.matchPrefixes?.some(
                      (prefix) =>
                        pathname === prefix ||
                        pathname.startsWith(`${prefix}/`),
                    ),
                  );

                const linkEl = (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    data-kubai-trigger={!isClassicTheme ? true : undefined}
                    onClick={() => isMobile && setMobileOpen(false)}
                    className={cn(
                      "group flex items-center text-[13px] font-medium transition-[background-color,color,border-color,padding,gap] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      isClassicTheme
                        ? "rounded-md px-2.5 py-2"
                        : "rounded-full px-3.5 py-2",
                      collapsed && !isMobile
                        ? "justify-center gap-0 px-2"
                        : "gap-2.5",
                      isClassicTheme
                        ? isActive
                          ? "bg-[#F0EFFF] text-[#635BDB] dark:bg-[#635BDB]/20 dark:text-[#A5B4FC]"
                          : "text-[#525866] hover:bg-[#F7F8FA] hover:text-[#20232B] dark:text-[#989EAA] dark:hover:bg-white/[0.05] dark:hover:text-[#F4F6FA]"
                        : isActive
                          ? "border border-[#B55E27]/25 bg-[#F9EBDE] text-[#8F4416] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_1px_2px_rgba(181,94,39,0.08)] dark:border-[#E29763]/28 dark:bg-[#E29763]/[0.13] dark:text-[#F0B489] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                          : "border border-transparent text-[#4B5262] hover:bg-[#ECEFF4] hover:text-[#1B1F27] dark:text-[#989EAA] dark:hover:bg-white/[0.045] dark:hover:border-white/[0.06] dark:hover:text-[#ECEEF2]",
                    )}
                  >
                    {isClassicTheme ? (
                      <ClassicIcon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive
                            ? "text-[#635BDB] dark:text-[#A5B4FC]"
                            : "text-[#737987] group-hover:text-[#20232B] dark:text-[#8B93A3] dark:group-hover:text-[#F4F6FA]",
                        )}
                      />
                    ) : (
                      <Icon
                        size={20}
                        className={cn(
                          "h-5 w-5 shrink-0 transition-all duration-200",
                          isActive
                            ? "text-[#B55E27] dark:text-[#EEAB7A]"
                            : cn(
                                item.iconColor,
                                "opacity-90 group-hover:opacity-100 group-hover:brightness-110",
                              ),
                        )}
                      />
                    )}
                    <span
                      className={cn(
                        "flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                        collapsed && !isMobile
                          ? "max-w-0 opacity-0"
                          : "flex-1 max-w-[190px] opacity-100",
                      )}
                    >
                      <span className="flex-1 truncate">{item.label}</span>
                      {badgeCount > 0 && (
                        <span
                          className={cn(
                            "flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold tabular-nums",
                            isClassicTheme
                              ? "bg-[#635BDB] text-white"
                              : "bg-[#B55E27] dark:bg-[#E29763]/20 dark:border dark:border-[#E29763]/35 dark:text-[#F0B489] text-white",
                          )}
                        >
                          {badgeCount > 99 ? "99+" : badgeCount}
                        </span>
                      )}
                    </span>
                  </Link>
                );

                if (collapsed && !isMobile) {
                  return (
                    <Tooltip key={item.href}>
                      <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                      <TooltipContent side="right">{item.label}</TooltipContent>
                    </Tooltip>
                  );
                }

                return linkEl;
              })}
            </div>
          );
        })}

        {/* Active Projects Quick Jump */}
        {(!collapsed || isMobile) && projects.length > 0 && (
          <div className="pt-5">
            <div className="px-2.5 pb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                Projects
              </span>
              <Link
                href="/projects"
                className="text-[11px] text-[#737987] hover:text-[#B55E27]"
              >
                All
              </Link>
            </div>
            <div className="space-y-0.5">
              {projects.slice(0, 5).map((p) => {
                const active = pathname === `/projects/${p.id}`;
                return (
                  <Link
                    key={p.id}
                    href={`/projects/${p.id}`}
                    onClick={() => isMobile && setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[12.5px] transition-colors",
                      active
                        ? "bg-[#FBF2EC] font-medium text-[#9E4F1E]"
                        : "text-[#525866] hover:bg-[#F7F8FA] hover:text-[#20232B]",
                    )}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate flex-1">{p.name}</span>
                    <span className="text-[10px] font-mono text-[#9CA3AF]">
                      {p.code}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Pinned Notes Quick Jump */}
        {(!collapsed || isMobile) && (
          <div className="pt-5">
            <div className="px-2.5 pb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                Notes
              </span>
              <Link
                href="/notes"
                className="text-[11px] text-[#737987] hover:text-[#B55E27]"
              >
                All
              </Link>
            </div>
            {livePinnedNotes.length === 0 ? (
              <p className="px-2.5 py-1 text-[11.5px] text-[#9CA3AF]">
                No pinned notes
              </p>
            ) : (
              <div className="space-y-0.5">
                {livePinnedNotes.slice(0, 6).map((note) => (
                  <Link
                    key={note.id}
                    href={`/notes?noteId=${note.id}`}
                    onClick={() => isMobile && setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[12.5px] text-[#525866] hover:bg-[#F7F8FA] hover:text-[#20232B] transition-colors"
                  >
                    <Pin className="h-3 w-3 shrink-0 text-[#B55E27]" />
                    <span className="truncate flex-1">
                      {note.title || "Untitled Note"}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Sidebar Footer: clock, theme, notifications, account */}
      <div className="border-t border-[#EAECF0] p-2.5 dark:border-white/[0.06]">
        {(() => {
          const compactFooter = collapsed && !isMobile;
          return compactFooter ? (
            <div className="flex flex-col items-center gap-1.5">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  {compactFooter ? (
                    <button
                      type="button"
                      aria-label="Account menu"
                      className="flex items-center justify-center rounded-full p-1 transition-colors hover:bg-[#F3F4F6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/30 dark:hover:bg-white/[0.06]"
                    >
                      <UserAvatar
                        name={user.name}
                        avatarUrl={user.avatarUrl}
                        size="md"
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="flex w-full min-w-0 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#F3F4F6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/30 dark:hover:bg-white/[0.05]"
                    >
                      <UserAvatar
                        name={user.name}
                        avatarUrl={user.avatarUrl}
                        size="md"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium text-[#20232B] dark:text-[#ECEEF2]">
                          {user.name}
                        </span>
                        <span className="block truncate text-[11px] text-[#737987]">
                          {user.designation || user.role}
                        </span>
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                    </button>
                  )}
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  side={isMobile ? "top" : "right"}
                  align="end"
                  sideOffset={12}
                  className="w-56"
                >
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#20232B] truncate">
                          {user.name}
                        </p>
                        <RoleBadge role={user.role} />
                      </div>
                      <p className="text-[11px] text-[#737987] truncate">
                        {user.email}
                      </p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/my-tasks">
                      <CheckSquare className="h-3.5 w-3.5 text-[#737987]" />
                      My Tasks
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/settings">
                      <Settings className="h-3.5 w-3.5 text-[#737987]" />
                      Account Settings
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-red-600 focus:text-red-600 focus:bg-red-50"
                    onSelect={async (e) => {
                      e.preventDefault();
                      await logoutAction();
                      window.location.href = "/login";
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                className="flex w-full items-center justify-center rounded-md p-2 text-[#737987] hover:bg-[#F7F8FA] hover:text-[#20232B] dark:hover:bg-white/[0.05] dark:hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-1 py-1 pl-2 pr-0.5">
                <HeaderClock variant="sidebar" />
                <ThemeCycleButton />
              </div>
              <div className="flex items-center gap-0.5 p-1">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    {compactFooter ? (
                      <button
                        type="button"
                        aria-label="Account menu"
                        className="flex items-center justify-center rounded-full p-1 transition-colors hover:bg-[#F3F4F6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/30 dark:hover:bg-white/[0.06]"
                      >
                        <UserAvatar
                          name={user.name}
                          avatarUrl={user.avatarUrl}
                          size="md"
                        />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-[#F3F4F6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B55E27]/30 dark:hover:bg-white/[0.05]"
                      >
                        <UserAvatar
                          name={user.name}
                          avatarUrl={user.avatarUrl}
                          size="md"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-medium text-[#20232B] dark:text-[#ECEEF2]">
                            {user.name}
                          </span>
                          <span className="block truncate text-[11px] text-[#737987]">
                            {user.designation || user.role}
                          </span>
                        </span>
                      </button>
                    )}
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    side={isMobile ? "top" : "right"}
                    align="end"
                    sideOffset={12}
                    className="w-56"
                  >
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#20232B] truncate">
                            {user.name}
                          </p>
                          <RoleBadge role={user.role} />
                        </div>
                        <p className="text-[11px] text-[#737987] truncate">
                          {user.email}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/my-tasks">
                        <CheckSquare className="h-3.5 w-3.5 text-[#737987]" />
                        My Tasks
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/settings">
                        <Settings className="h-3.5 w-3.5 text-[#737987]" />
                        Account Settings
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-red-600 focus:text-red-600 focus:bg-red-50"
                      onSelect={async (e) => {
                        e.preventDefault();
                        await logoutAction();
                        window.location.href = "/login";
                      }}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#F7F8FA]">
      {/* Mandatory Popup Notification Gate */}
      <NotificationGate />

      {/* Desktop Sticky / Fixed-Viewport Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex h-screen shrink-0 flex-col border-r border-[#D5DCE6] bg-white shadow-[1px_0_14px_-8px_rgba(15,23,42,0.12)] dark:shadow-none dark:bg-[#0D0E11] dark:border-white/[0.07] transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] overflow-hidden z-30",
          collapsed ? "w-[68px]" : "w-[264px]",
        )}
      >
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="p-0 w-[260px]" hideClose>
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {renderSidebarNav(true)}
        </SheetContent>
      </Sheet>

      {/* Main Content Area (independently scrollable so sidebar stays locked) */}
      <div className="flex flex-1 flex-col min-w-0 h-screen overflow-y-auto overflow-x-hidden">
        {/* Mobile-only top bar (desktop controls live in the sidebar) */}
        <div className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-[#D5DCE6] bg-white/95 px-3 backdrop-blur-md dark:border-white/[0.07] dark:bg-[#0B0C0F]/85 lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <Link href="/dashboard" className="flex items-center">
            <BrandLogo variant="compact" size="sm" />
          </Link>
          <Link
            href="/inbox"
            aria-label={
              unreadCount
                ? `Notifications, ${unreadCount} unread`
                : "Notifications"
            }
            className="relative ml-auto rounded-full p-2 text-[#525866] hover:bg-[#F3F4F6] dark:text-[#A8B0BE] dark:hover:bg-white/[0.06]"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#EF4444] ring-2 ring-white dark:ring-[#0B0C0F]" />
            )}
          </Link>
        </div>

        {/* Page Container */}
        <main
          className={cn(
            "flex-1 w-full",
            isChatRoute ? "" : "p-5 lg:p-7",
          )}
        >
          {children}
        </main>
      </div>

      {/* Floating chat launcher (hidden on the full /chat page) */}
      <ChatBubble />

      {/* Quick Create Task Modal */}
      {canCreateTasks && (
        <CreateTaskDialog
          open={createTaskOpen}
          onOpenChange={setCreateTaskOpen}
          projects={projects}
          users={users}
          tags={tags}
        />
      )}
    </div>
  );
}

const THEME_ORDER = ["system", "light", "dark"] as const;

function ThemeCycleButton() {
  const { theme, setTheme } = useTheme();
  const current = (THEME_ORDER as readonly string[]).includes(theme)
    ? (theme as (typeof THEME_ORDER)[number])
    : "system";
  const next =
    THEME_ORDER[(THEME_ORDER.indexOf(current) + 1) % THEME_ORDER.length];
  const Icon = current === "light" ? Sun : current === "dark" ? Moon : Monitor;
  const label = `Theme: ${current}. Switch to ${next}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={() => setTheme(next)}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#737987] transition-colors hover:bg-[#EEF0F4] hover:text-[#20232B] dark:text-[#8B93A3] dark:hover:bg-white/[0.06] dark:hover:text-white"
        >
          <Icon className="h-3.5 w-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" className="capitalize">
        {current} theme
      </TooltipContent>
    </Tooltip>
  );
}
