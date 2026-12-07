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
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Inbox,
  LayeredBookmarkCheck,
  LayeredChartBar,
  LayeredFolder,
  LayeredInbox,
  LayeredLayoutDashboard,
  LayeredListChecks,
  LayeredNotebookPen,
  LayeredSettings,
  LayeredStickyNote,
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
  Trophy,
  Users,
} from "@/components/icons";
import { cn, formatRelativeTime } from "@/lib/utils";
import { toast } from "sonner";
import {
  getDesktopNotificationPermission,
  isDesktopNotifyEnabled,
  playNotificationChime,
  registerWebPushSubscription,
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
  ListTodo as LucideListTodo,
  NotebookPen as LucideNotebookPen,
  Settings as LucideSettings,
  StickyNote as LucideStickyNote,
  Trophy as LucideTrophy,
  Users as LucideUsers,
  type LucideIcon,
} from "lucide-react";
import { CreateTaskDialog } from "@/components/tasks/create-task-dialog";
import { ThemeToggle, useTheme } from "@/components/shared/theme-provider";
import { HeaderClock } from "@/components/layout/header-clock";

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
        label: "Inbox",
        href: "/inbox",
        icon: LayeredInbox,
        classicIcon: LucideInbox,
        iconColor: "text-[#2D86A8] dark:text-[#4BA8CC]",
        showBadge: true,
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
        icon: Trophy,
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
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [livePinnedNotes, setLivePinnedNotes] = useState(pinnedNotes);

  useEffect(() => {
    setLivePinnedNotes(pinnedNotes);
  }, [pinnedNotes]);

  useEffect(() => {
    const onPinnedUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{ id: string; title: string }[]>
      ).detail;
      if (Array.isArray(detail)) {
        setLivePinnedNotes(detail);
      }
    };
    window.addEventListener("meridian:pinned-notes-updated", onPinnedUpdated);
    return () =>
      window.removeEventListener(
        "meridian:pinned-notes-updated",
        onPinnedUpdated
      );
  }, []);

  // Notifications state with near-real-time SSE + OS desktop popouts
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [notifOpen, setNotifOpen] = useState(false);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const baseTitleRef = useRef<string>("");

  // Global search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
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
      baseTitleRef.current = cleanCurrent || "Lakshya";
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
        const newlyArrived = incoming.filter(
          (n) => !n.isRead && !seenNotifIdsRef.current!.has(n.id)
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
            (event as MessageEvent).data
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
            n.id === detail.readId ? { ...n, isRead: true } : n
          )
        );
      }
    };

    window.addEventListener("meridian:notifications-updated", onNotifUpdated);
    return () =>
      window.removeEventListener(
        "meridian:notifications-updated",
        onNotifUpdated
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
        searchInputRef.current?.focus();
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

  const markAsRead = async (id: string, link?: string | null) => {
    const target = notifications.find((n) => n.id === id);
    const wasUnread = target ? !target.isRead : false;

    if (wasUnread) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }

    setNotifOpen(false);
    if (wasUnread) {
      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      }).catch(() => {});
    }
    if (link) router.push(link);
  };

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const canCreateTasks = user.role === "ADMIN" || user.role === "MANAGER";

  const renderSidebarNav = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white dark:bg-[#0D0E11]">
      {/* Brand Header */}
      <div
        className={cn(
          "flex h-[60px] items-center border-b border-[#EAECF0] px-4",
          collapsed && !isMobile ? "justify-center px-2" : "justify-between"
        )}
      >
        <Link
          href="/dashboard"
          className="flex items-center gap-2 min-w-0"
          onClick={() => isMobile && setMobileOpen(false)}
        >
          {collapsed && !isMobile ? (
            <img
              src="/logo-icon.png"
              alt="Lakshya"
              className="h-7 w-7 object-contain shrink-0"
            />
          ) : (
            <>
              <img
                src="/logo.png"
                alt="Lakshya — Plan · Organize · Achieve"
                className="h-9 w-auto max-w-[180px] object-contain dark:hidden"
              />
              <img
                src="/logo-dark.png"
                alt="Lakshya — Plan · Organize · Achieve"
                className="hidden h-9 w-auto max-w-[180px] object-contain dark:block"
              />
            </>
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

      {/* Navigation Links Grouped by Section */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_SECTIONS.map((section, sectionIdx) => {
          const visibleItems = section.items.filter(
            (item) => !item.roles || item.roles.includes(user.role)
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
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/dashboard" &&
                    pathname.startsWith(`${item.href}/`)) ||
                  Boolean(
                    item.matchPrefixes?.some(
                      (prefix) =>
                        pathname === prefix || pathname.startsWith(`${prefix}/`)
                    )
                  );

                const linkEl = (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    data-kubai-trigger={!isClassicTheme ? true : undefined}
                    onClick={() => isMobile && setMobileOpen(false)}
                    className={cn(
                      "group flex items-center gap-2.5 text-[13px] font-medium transition-all duration-150",
                      isClassicTheme
                        ? "rounded-md px-2.5 py-2"
                        : "rounded-full px-3.5 py-2",
                      collapsed && !isMobile ? "justify-center px-2" : "",
                      isClassicTheme
                        ? isActive
                          ? "bg-[#F0EFFF] text-[#635BDB] dark:bg-[#635BDB]/20 dark:text-[#A5B4FC]"
                          : "text-[#525866] hover:bg-[#F7F8FA] hover:text-[#20232B] dark:text-[#989EAA] dark:hover:bg-white/[0.05] dark:hover:text-[#F4F6FA]"
                        : isActive
                        ? "border border-[#B55E27]/25 bg-[#F9EBDE] text-[#8F4416] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_1px_2px_rgba(181,94,39,0.08)] dark:border-[#E29763]/28 dark:bg-[#E29763]/[0.13] dark:text-[#F0B489] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                        : "border border-transparent text-[#4B5262] hover:bg-[#ECEFF4] hover:text-[#1B1F27] dark:text-[#989EAA] dark:hover:bg-white/[0.045] dark:hover:border-white/[0.06] dark:hover:text-[#ECEEF2]"
                    )}
                  >
                    {isClassicTheme ? (
                      <ClassicIcon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive
                            ? "text-[#635BDB] dark:text-[#A5B4FC]"
                            : "text-[#737987] group-hover:text-[#20232B] dark:text-[#8B93A3] dark:group-hover:text-[#F4F6FA]"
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
                                "opacity-90 group-hover:opacity-100 group-hover:brightness-110"
                              )
                        )}
                      />
                    )}
                    {(!collapsed || isMobile) && (
                      <>
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.showBadge && unreadCount > 0 && (
                          <span
                            className={cn(
                              "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold tabular-nums",
                              isClassicTheme
                                ? "bg-[#635BDB] text-white"
                                : "bg-[#B55E27] dark:bg-[#E29763]/20 dark:border dark:border-[#E29763]/35 dark:text-[#F0B489] text-white"
                            )}
                          >
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        )}
                      </>
                    )}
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
                        : "text-[#525866] hover:bg-[#F7F8FA] hover:text-[#20232B]"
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

      {/* Sidebar Footer */}
      <div className="border-t border-[#EAECF0] p-2.5">
        {collapsed && !isMobile ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            className="flex w-full items-center justify-center rounded-md p-2 text-[#737987] hover:bg-[#F7F8FA] hover:text-[#20232B]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : (
          <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-medium text-[#20232B]">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-[#737987]">
                {user.designation || user.role}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#F7F8FA]">
      {/* Desktop Sticky / Fixed-Viewport Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex h-screen shrink-0 flex-col border-r border-[#D5DCE6] bg-white shadow-[1px_0_14px_-8px_rgba(15,23,42,0.12)] dark:shadow-none dark:bg-[#0D0E11] dark:border-white/[0.07] transition-[width] duration-200 z-30",
          collapsed ? "w-[68px]" : "w-[264px]"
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
      <div className="flex flex-1 flex-col min-w-0 h-screen overflow-y-auto">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-[#D5DCE6] bg-white/95 shadow-[0_1px_10px_-6px_rgba(15,23,42,0.09)] dark:shadow-none dark:bg-[#0B0C0F]/85 dark:border-white/[0.07] backdrop-blur-md px-4 lg:px-7">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden shrink-0"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            {/* Global Search */}
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => searchResults && setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                placeholder="Search tasks, projects, teammates..."
                className="dm-well h-9 w-full rounded-full border border-[#EAECF0] bg-[#F7F8FA] pl-9 pr-12 text-[12.5px] text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] dark:focus:border-[#E29763]/55 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#B55E27]/15 dark:focus:ring-[#E29763]/20 transition-all"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-full border border-[#E2E6EE] bg-white dark:bg-[#17191E] dark:border-white/[0.09] px-2 py-0.5 text-[10px] font-medium text-[#9CA3AF] sm:inline-block">
                ⌘K
              </kbd>

              {searchOpen && searchResults && (
                <div className="dm-card absolute left-0 right-0 top-11 z-50 rounded-[24px] border border-[#EAECF0] bg-white p-2.5 shadow-lg space-y-2">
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
                              {(t.matchType === "phonetic" || t.matchType === "fuzzy") && (
                                <span className="rounded bg-[#FBF2EC] px-1.5 py-0.5 text-[9.5px] font-medium text-[#9E4F1E] shrink-0">
                                  {t.matchType === "phonetic" ? "Phonetic" : "Fuzzy"}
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
                              {(p.matchType === "phonetic" || p.matchType === "fuzzy") && (
                                <span className="ml-auto rounded bg-[#FBF2EC] px-1.5 py-0.5 text-[9.5px] font-medium text-[#9E4F1E] shrink-0">
                                  {p.matchType === "phonetic" ? "Phonetic" : "Fuzzy"}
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
                                router.push(`/team?q=${encodeURIComponent(person.name)}`);
                              }}
                              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-[#F7F8FA]"
                            >
                              <span className="flex items-center gap-1.5 font-medium text-[#20232B]">
                                {person.name}
                                {(person.matchType === "phonetic" || person.matchType === "fuzzy") && (
                                  <span className="rounded bg-[#FBF2EC] px-1.5 py-0.5 text-[9.5px] font-medium text-[#9E4F1E]">
                                    {person.matchType === "phonetic" ? "Phonetic" : "Fuzzy"}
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
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Real-time Date & Time in User's Time Zone */}
            <HeaderClock />

            {/* Light / Dark Theme Toggle */}
            <ThemeToggle />

            {/* Notifications Popover */}
            <Popover open={notifOpen} onOpenChange={setNotifOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative h-8 w-8"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4 text-[#525866]" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#EF4444] ring-2 ring-white" />
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[360px]">
                <div className="flex items-center justify-between border-b border-[#EAECF0] px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-[#20232B]">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-[#FBF2EC] px-1.5 py-0.5 text-[10px] font-semibold text-[#9E4F1E]">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B55E27] hover:text-[#9E4F1E]"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-[340px] overflow-y-auto divide-y divide-[#EAECF0]">
                  {notifications.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#737987]">
                      You&apos;re all caught up. No notifications yet.
                    </div>
                  ) : (
                    notifications.slice(0, 10).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => markAsRead(n.id, n.link)}
                        className={cn(
                          "flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[#F7F8FA]",
                          !n.isRead && "bg-[#FBF2EC]/40"
                        )}
                      >
                        <div
                          className={cn(
                            "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                            n.isRead ? "bg-transparent" : "bg-[#B55E27]"
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[#20232B] truncate">
                            {n.title}
                          </p>
                          <p className="text-[11.5px] text-[#737987] line-clamp-2 mt-0.5">
                            {n.message}
                          </p>
                          <p className="text-[10.5px] text-[#9CA3AF] mt-1">
                            {formatRelativeTime(n.createdAt)}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                <div className="border-t border-[#EAECF0] px-3.5 py-2 text-center">
                  <Link
                    href="/inbox"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs font-medium text-[#B55E27] hover:text-[#9E4F1E]"
                  >
                    View all in Inbox
                  </Link>
                </div>
              </PopoverContent>
            </Popover>

            {/* User Profile Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-md p-1 hover:bg-[#F7F8FA] transition-colors focus:outline-none"
                >
                  <UserAvatar
                    name={user.name}
                    avatarUrl={user.avatarUrl}
                    size="md"
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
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
        </header>

        {/* Page Container */}
        <main className="flex-1 p-5 lg:p-7 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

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
