"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Copy,
  Eye,
  FolderKanban,
  LayeredFolder,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from "@/components/icons";
import {
  Archive,
  ArchiveRestore,
  EyeOff,
  LayoutGrid,
  List,
} from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@prisma/client";
import type { ProjectListItem, UserSummary } from "@/types";
import {
  deleteProjectAction,
  setProjectArchiveStatusAction,
} from "@/actions/projects";
import { formatShortDate } from "@/lib/utils";
import { useProjectPrefs } from "@/lib/project-prefs";
import { getDiceBearProjectIconUrl } from "@/lib/avatar";
import { matchesPhoneticQuery } from "@/lib/search/phonetic";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { UserAvatar } from "@/components/ui/avatar";
import {
  PriorityBadge,
  ProjectStatusBadge,
} from "@/components/shared/badges";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProjectFormDialog } from "@/components/projects/project-form-dialog";
import { CopyProjectDialog } from "@/components/projects/copy-project-dialog";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { EmptyState } from "@/components/shared/empty-state";

export function ProjectsListClient({
  projects,
  users,
  departments = [],
  currentUserId,
  currentUserRole,
}: {
  projects: ProjectListItem[];
  users: UserSummary[];
  departments?: { id: string; name: string }[];
  currentUserId: string;
  currentUserRole: Role;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [archiveTab, setArchiveTab] = useState<"active" | "archived" | "hidden">(
    "active"
  );
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = viewMode === "list" ? 15 : 9;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("taskquay:projects-view");
      if (saved === "grid" || saved === "list") {
        setViewMode(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleViewModeChange = (next: "grid" | "list") => {
    setViewMode(next);
    setPage(1);
    try {
      window.localStorage.setItem("taskquay:projects-view", next);
    } catch {
      // ignore storage errors
    }
  };

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectListItem | null>(null);
  const [copyingProject, setCopyingProject] =
    useState<ProjectListItem | null>(null);
  const [deletingProject, setDeletingProject] =
    useState<ProjectListItem | null>(null);

  const { pinnedIds, isPinned, isHidden, togglePin, toggleHide } =
    useProjectPrefs(currentUserId);

  const canCreate =
    currentUserRole === "ADMIN" || currentUserRole === "MANAGER";

  const activeProjectsCount = useMemo(
    () =>
      projects.filter((p) => p.status !== "ARCHIVED" && !isHidden(p.id)).length,
    [projects, isHidden]
  );
  const archivedProjectsCount = useMemo(
    () =>
      projects.filter((p) => p.status === "ARCHIVED" && !isHidden(p.id)).length,
    [projects, isHidden]
  );
  const hiddenProjectsCount = useMemo(
    () => projects.filter((p) => isHidden(p.id)).length,
    [projects, isHidden]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      const hidden = isHidden(p.id);
      if (archiveTab === "hidden") {
        if (!hidden) return false;
      } else {
        if (hidden) return false;
        if (archiveTab === "archived") {
          if (p.status !== "ARCHIVED") return false;
        } else {
          if (p.status === "ARCHIVED") return false;
          if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
        }
      }
      if (priorityFilter !== "ALL" && p.priority !== priorityFilter)
        return false;
      if (
        q &&
        !matchesPhoneticQuery(q, [p.name, p.code, p.manager.name])
      ) {
        return false;
      }
      return true;
    });

    if (archiveTab === "hidden") return list;

    return [...list].sort((a, b) => {
      const ai = pinnedIds.indexOf(a.id);
      const bi = pinnedIds.indexOf(b.id);
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return 0;
    });
  }, [
    projects,
    search,
    archiveTab,
    statusFilter,
    priorityFilter,
    isHidden,
    pinnedIds,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedProjects = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleDelete = async () => {
    if (!deletingProject) return;
    const res = await deleteProjectAction(deletingProject.id);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Project "${deletingProject.name}" deleted`);
    setDeletingProject(null);
    router.refresh();
  };

  const handleToggleArchive = async (
    project: ProjectListItem,
    archive: boolean
  ) => {
    const res = await setProjectArchiveStatusAction(project.id, archive);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(
      archive
        ? `"${project.name}" moved to Archive`
        : `"${project.name}" restored from Archive`
    );
    router.refresh();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#20232B]">
            Projects
          </h1>
          <p className="text-[13px] text-[#737987] mt-0.5">
            Active initiatives, delivery timelines, project leads, and team workspaces.
          </p>
        </div>

        {canCreate && (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Active vs Archived Toggle */}
        <div className="inline-flex items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#111318]">
          <button
            type="button"
            onClick={() => {
              setArchiveTab("active");
              setPage(1);
            }}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              archiveTab === "active"
                ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF] dark:hover:text-[#F4F6FA]"
            }`}
          >
            Projects ({activeProjectsCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setArchiveTab("archived");
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              archiveTab === "archived"
                ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF] dark:hover:text-[#F4F6FA]"
            }`}
          >
            <Archive className="h-3 w-3" />
            Archived ({archivedProjectsCount})
          </button>
          {hiddenProjectsCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setArchiveTab("hidden");
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                archiveTab === "hidden"
                  ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                  : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF] dark:hover:text-[#F4F6FA]"
              }`}
            >
              <EyeOff className="h-3 w-3" />
              Hidden ({hiddenProjectsCount})
            </button>
          )}
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#647082]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name or code..."
            className="dm-well h-9 w-full rounded-full border border-[#C8D0DE] bg-white pl-9 pr-3.5 text-xs focus:border-[#B55E27] focus:outline-none focus:ring-2 focus:ring-[#B55E27]/15"
          />
        </div>

        {archiveTab === "active" && (
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-[148px] text-xs">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="PLANNING">Planning</SelectItem>
              <SelectItem value="ON_HOLD">On Hold</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
            </SelectContent>
          </Select>
        )}

        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="h-9 w-[148px] text-xs">
            <SelectValue placeholder="All Priorities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Priorities</SelectItem>
            <SelectItem value="MAYDAY">Mayday</SelectItem>
            <SelectItem value="URGENT">Urgent</SelectItem>
            <SelectItem value="HIGH">High</SelectItem>
            <SelectItem value="MEDIUM">Medium</SelectItem>
            <SelectItem value="LOW">Low</SelectItem>
          </SelectContent>
        </Select>

        {/* Grid / List View Switcher */}
        <div
          className="ml-auto inline-flex items-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] p-0.5 dark:border-white/[0.08] dark:bg-[#111318]"
          role="group"
          aria-label="Project layout view"
        >
          <button
            type="button"
            onClick={() => handleViewModeChange("grid")}
            aria-pressed={viewMode === "grid"}
            title="Grid view"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              viewMode === "grid"
                ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF] dark:hover:text-[#F4F6FA]"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => handleViewModeChange("list")}
            aria-pressed={viewMode === "list"}
            title="List view"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              viewMode === "list"
                ? "bg-white text-[#9E4F1E] shadow-xs dark:bg-[#2A1E17] dark:text-[#E29763]"
                : "text-[#737987] hover:text-[#20232B] dark:text-[#9CA3AF] dark:hover:text-[#F4F6FA]"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            List
          </button>
        </div>
      </div>

      {/* Projects Grid or List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={
            <LayeredFolder
              size={30}
              className="h-7 w-7 text-[#B55E27] dark:text-[#E8A677]"
            />
          }
          title="No projects found"
          description={
            canCreate
              ? "Create a project to organize tasks, milestones, and team members."
              : "You have not been assigned to any projects yet."
          }
        />
      ) : viewMode === "list" ? (
        <div className="dm-card overflow-hidden rounded-[22px] border border-[#EAECF0] bg-white dark:border-white/[0.08] dark:bg-[#14161B]">
          <div className="hidden lg:grid lg:grid-cols-[minmax(0,2.2fr)_116px_96px_minmax(130px,1.1fr)_120px_110px_40px] items-center gap-3 border-b border-[#EAECF0] bg-[#F7F8FA]/80 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#737987] dark:border-white/[0.08] dark:bg-white/[0.02] dark:text-[#8E95A4]">
            <span>Project</span>
            <span>Status</span>
            <span>Priority</span>
            <span>Progress</span>
            <span>Team</span>
            <span>Target Date</span>
            <span className="sr-only">Actions</span>
          </div>
          <div className="divide-y divide-[#EAECF0] dark:divide-white/[0.06]">
            {paginatedProjects.map((project) => {
              const canManage =
                currentUserRole === "ADMIN" ||
                project.managerId === currentUserId ||
                project.members.some(
                  (m) => m.user.id === currentUserId && m.role === "LEAD"
                );
              const canCopy = canCreate || canManage;
              const pinned = isPinned(project.id);
              const hidden = isHidden(project.id);

              return (
                <div
                  key={project.id}
                  className="group grid grid-cols-1 lg:grid-cols-[minmax(0,2.2fr)_116px_96px_minmax(130px,1.1fr)_120px_110px_40px] items-center gap-3 px-4 py-3 transition-colors hover:bg-[#F7F8FA]/70 dark:hover:bg-white/[0.025]"
                >
                  {/* Project identity */}
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <Link
                      href={`/projects/${project.id}`}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      <img
                        src={getDiceBearProjectIconUrl(
                          `${project.code}-${project.name}`,
                          project.color
                        )}
                        alt={project.name}
                        className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-black/5 dark:ring-white/10"
                        style={{ backgroundColor: project.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <h3 className="truncate text-[14px] font-semibold text-[#20232B] group-hover:text-[#9E4F1E] transition-colors dark:text-[#F4F6FA] dark:group-hover:text-[#E29763]">
                            {project.name}
                          </h3>
                          {pinned && (
                            <Pin
                              className="h-3.5 w-3.5 shrink-0 rotate-45 text-[#B55E27] dark:text-[#E29763]"
                              aria-label="Pinned project"
                            />
                          )}
                          <span className="shrink-0 rounded-md border border-[#EAECF0] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-[#525866] dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#A8B0BE]">
                            {project.code}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11.5px] text-[#737987] dark:text-[#8E95A4]">
                          Lead: {project.manager.name}
                          {project.description ? ` · ${project.description}` : ""}
                        </p>
                      </div>
                    </Link>

                    {/* Mobile actions menu */}
                    <div className="lg:hidden">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0"
                            aria-label={`Project options for ${project.name}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => {
                              const nowPinned = togglePin(project.id);
                              toast.success(
                                nowPinned
                                  ? `Pinned "${project.name}" to top`
                                  : `Unpinned "${project.name}"`
                              );
                            }}
                          >
                            {pinned ? (
                              <PinOff className="h-3.5 w-3.5 text-[#737987]" />
                            ) : (
                              <Pin className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
                            )}
                            {pinned ? "Unpin Project" : "Pin to Top"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              const nowHidden = toggleHide(project.id);
                              toast.success(
                                nowHidden
                                  ? `Hidden "${project.name}" from your view`
                                  : `Unhid "${project.name}"`
                              );
                              if (!nowHidden && hiddenProjectsCount <= 1 && archiveTab === "hidden") {
                                setArchiveTab("active");
                              }
                            }}
                          >
                            {hidden ? (
                              <Eye className="h-3.5 w-3.5 text-[#737987]" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-[#737987]" />
                            )}
                            {hidden ? "Unhide Project" : "Hide Project"}
                          </DropdownMenuItem>
                          {canCopy && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setCopyingProject(project)}
                              >
                                <Copy className="h-3.5 w-3.5 text-[#737987]" />
                                Copy Project
                              </DropdownMenuItem>
                            </>
                          )}
                          {canManage && (
                            <>
                              {!canCopy && <DropdownMenuSeparator />}
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditing(project);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5 text-[#737987]" />
                                Edit Project
                              </DropdownMenuItem>
                              {project.status === "COMPLETED" && (
                                <DropdownMenuItem
                                  onClick={() => handleToggleArchive(project, true)}
                                >
                                  <Archive className="h-3.5 w-3.5 text-[#737987]" />
                                  Move to Archive
                                </DropdownMenuItem>
                              )}
                              {project.status === "ARCHIVED" && (
                                <DropdownMenuItem
                                  onClick={() => handleToggleArchive(project, false)}
                                >
                                  <ArchiveRestore className="h-3.5 w-3.5 text-[#737987]" />
                                  Restore from Archive
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                className="text-red-600 focus:text-red-600 focus:bg-red-50"
                                onClick={() => setDeletingProject(project)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Project
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  {/* Status */}
                  <div className="flex items-center gap-2 lg:block">
                    <ProjectStatusBadge status={project.status} />
                    <div className="lg:hidden">
                      <PriorityBadge priority={project.priority} />
                    </div>
                  </div>

                  {/* Priority (desktop) */}
                  <div className="hidden lg:block">
                    <PriorityBadge priority={project.priority} />
                  </div>

                  {/* Progress */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#737987] dark:text-[#8E95A4]">
                        {project.taskStats.completed}/{project.taskStats.total} done
                        {project.taskStats.overdue > 0 && (
                          <span className="ml-1.5 font-medium text-[#EF4444]">
                            · {project.taskStats.overdue} overdue
                          </span>
                        )}
                      </span>
                      <span className="font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                        {project.taskStats.progress}%
                      </span>
                    </div>
                    <Progress value={project.taskStats.progress} className="h-1.5" />
                  </div>

                  {/* Team */}
                  <div className="flex items-center -space-x-1.5">
                    {project.members.slice(0, 4).map((m) => (
                      <UserAvatar
                        key={m.id}
                        name={m.user.name}
                        avatarUrl={m.user.avatarUrl}
                        size="xs"
                        className="ring-2 ring-white dark:ring-[#14161B]"
                      />
                    ))}
                    {project.members.length > 4 && (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] text-[9.5px] font-medium text-[#525866] ring-2 ring-white dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#CBD5E1] dark:ring-[#14161B]">
                        +{project.members.length - 4}
                      </span>
                    )}
                  </div>

                  {/* Target Date */}
                  <div className="flex items-center gap-1 text-[11.5px] text-[#737987] dark:text-[#8E95A4]">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {project.endDate ? formatShortDate(project.endDate) : "No date"}
                    </span>
                  </div>

                  {/* Desktop actions menu */}
                  <div className="hidden lg:flex justify-end">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          aria-label={`Project options for ${project.name}`}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => {
                            const nowPinned = togglePin(project.id);
                            toast.success(
                              nowPinned
                                ? `Pinned "${project.name}" to top`
                                : `Unpinned "${project.name}"`
                            );
                          }}
                        >
                          {pinned ? (
                            <PinOff className="h-3.5 w-3.5 text-[#737987]" />
                          ) : (
                            <Pin className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
                          )}
                          {pinned ? "Unpin Project" : "Pin to Top"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            const nowHidden = toggleHide(project.id);
                            toast.success(
                              nowHidden
                                ? `Hidden "${project.name}" from your view`
                                : `Unhid "${project.name}"`
                            );
                            if (!nowHidden && hiddenProjectsCount <= 1 && archiveTab === "hidden") {
                              setArchiveTab("active");
                            }
                          }}
                        >
                          {hidden ? (
                            <Eye className="h-3.5 w-3.5 text-[#737987]" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-[#737987]" />
                          )}
                          {hidden ? "Unhide Project" : "Hide Project"}
                        </DropdownMenuItem>
                        {canCopy && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => setCopyingProject(project)}
                            >
                              <Copy className="h-3.5 w-3.5 text-[#737987]" />
                              Copy Project
                            </DropdownMenuItem>
                          </>
                        )}
                        {canManage && (
                          <>
                            {!canCopy && <DropdownMenuSeparator />}
                            <DropdownMenuItem
                              onClick={() => {
                                setEditing(project);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5 text-[#737987]" />
                              Edit Project
                            </DropdownMenuItem>
                            {project.status === "COMPLETED" && (
                              <DropdownMenuItem
                                onClick={() => handleToggleArchive(project, true)}
                              >
                                <Archive className="h-3.5 w-3.5 text-[#737987]" />
                                Move to Archive
                              </DropdownMenuItem>
                            )}
                            {project.status === "ARCHIVED" && (
                              <DropdownMenuItem
                                onClick={() => handleToggleArchive(project, false)}
                              >
                                <ArchiveRestore className="h-3.5 w-3.5 text-[#737987]" />
                                Restore from Archive
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              className="text-red-600 focus:text-red-600 focus:bg-red-50"
                              onClick={() => setDeletingProject(project)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete Project
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {paginatedProjects.map((project) => {
            const canManage =
              currentUserRole === "ADMIN" ||
              project.managerId === currentUserId ||
              project.members.some(
                (m) => m.user.id === currentUserId && m.role === "LEAD"
              );
            const canCopy = canCreate || canManage;
            const pinned = isPinned(project.id);
            const hidden = isHidden(project.id);

            return (
              <div
                key={project.id}
                className="dm-card dm-card-interactive group flex flex-col rounded-[24px] border border-[#EAECF0] bg-white p-5 transition-all"
              >
                {/* Top Bar */}
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/projects/${project.id}`}
                    className="flex items-center gap-3 min-w-0 flex-1"
                  >
                    <img
                      src={getDiceBearProjectIconUrl(
                        `${project.code}-${project.name}`,
                        project.color
                      )}
                      alt={project.name}
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-black/5 dark:ring-white/10"
                      style={{ backgroundColor: project.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="truncate text-[15px] font-semibold text-[#20232B] group-hover:text-[#9E4F1E] transition-colors">
                          {project.name}
                        </h3>
                        {pinned && (
                          <Pin
                            className="h-3.5 w-3.5 shrink-0 rotate-45 text-[#B55E27] dark:text-[#E29763]"
                            aria-label="Pinned project"
                          />
                        )}
                        <span className="shrink-0 rounded-md border border-[#EAECF0] bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-[#525866] dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#A8B0BE]">
                          {project.code}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11.5px] text-[#737987] dark:text-[#8E95A4]">
                        Lead: {project.manager.name}
                      </p>
                    </div>
                  </Link>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0"
                        aria-label={`Project options for ${project.name}`}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={() => {
                          const nowPinned = togglePin(project.id);
                          toast.success(
                            nowPinned
                              ? `Pinned "${project.name}" to top`
                              : `Unpinned "${project.name}"`
                          );
                        }}
                      >
                        {pinned ? (
                          <PinOff className="h-3.5 w-3.5 text-[#737987]" />
                        ) : (
                          <Pin className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
                        )}
                        {pinned ? "Unpin Project" : "Pin to Top"}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          const nowHidden = toggleHide(project.id);
                          toast.success(
                            nowHidden
                              ? `Hidden "${project.name}" from your view`
                              : `Unhid "${project.name}"`
                          );
                          if (!nowHidden && hiddenProjectsCount <= 1 && archiveTab === "hidden") {
                            setArchiveTab("active");
                          }
                        }}
                      >
                        {hidden ? (
                          <Eye className="h-3.5 w-3.5 text-[#737987]" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-[#737987]" />
                        )}
                        {hidden ? "Unhide Project" : "Hide Project"}
                      </DropdownMenuItem>
                      {canCopy && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => setCopyingProject(project)}
                          >
                            <Copy className="h-3.5 w-3.5 text-[#737987]" />
                            Copy Project
                          </DropdownMenuItem>
                        </>
                      )}
                      {canManage && (
                        <>
                          {!canCopy && <DropdownMenuSeparator />}
                          <DropdownMenuItem
                            onClick={() => {
                              setEditing(project);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5 text-[#737987]" />
                            Edit Project
                          </DropdownMenuItem>
                          {project.status === "COMPLETED" && (
                            <DropdownMenuItem
                              onClick={() => handleToggleArchive(project, true)}
                            >
                              <Archive className="h-3.5 w-3.5 text-[#737987]" />
                              Move to Archive
                            </DropdownMenuItem>
                          )}
                          {project.status === "ARCHIVED" && (
                            <DropdownMenuItem
                              onClick={() => handleToggleArchive(project, false)}
                            >
                              <ArchiveRestore className="h-3.5 w-3.5 text-[#737987]" />
                              Restore from Archive
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            className="text-red-600 focus:text-red-600 focus:bg-red-50"
                            onClick={() => setDeletingProject(project)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete Project
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Description */}
                <p className="mt-3 text-[12.5px] leading-relaxed text-[#525866] line-clamp-2 min-h-[38px] break-words [overflow-wrap:anywhere]">
                  {project.description || "No project description provided."}
                </p>

                {/* Status & Priority */}
                <div className="mt-3 flex items-center gap-2">
                  <ProjectStatusBadge status={project.status} />
                  <PriorityBadge priority={project.priority} />
                  {project.taskStats.overdue > 0 && (
                    <span className="ml-auto text-[11px] font-medium text-[#EF4444]">
                      {project.taskStats.overdue} overdue
                    </span>
                  )}
                </div>

                {/* Progress */}
                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#737987]">
                      {project.taskStats.completed}/{project.taskStats.total}{" "}
                      tasks completed
                    </span>
                    <span className="font-semibold text-[#20232B]">
                      {project.taskStats.progress}%
                    </span>
                  </div>
                  <Progress value={project.taskStats.progress} />
                </div>

                {/* Footer: Members + End Date */}
                <div className="mt-4 pt-3 border-t border-[#F1F3F7] flex items-center justify-between gap-2">
                  <div className="flex items-center -space-x-1.5">
                    {project.members.slice(0, 5).map((m) => (
                      <UserAvatar
                        key={m.id}
                        name={m.user.name}
                        avatarUrl={m.user.avatarUrl}
                        size="sm"
                        className="ring-2 ring-white"
                      />
                    ))}
                    {project.members.length > 5 && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#EAECF0] bg-[#F7F8FA] text-[10px] font-medium text-[#525866] ring-2 ring-white">
                        +{project.members.length - 5}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 text-[11.5px] text-[#737987]">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {project.endDate
                        ? formatShortDate(project.endDate)
                        : "No end date"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PaginationBar
        currentPage={safePage}
        totalItems={filtered.length}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        itemLabel="projects"
      />

      <ProjectFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        users={users}
        departments={departments}
        currentUserId={currentUserId}
        currentUserRole={currentUserRole}
        editingProject={editing}
      />

      <CopyProjectDialog
        open={Boolean(copyingProject)}
        onOpenChange={(open) => !open && setCopyingProject(null)}
        sourceProject={copyingProject}
      />

      <Dialog
        open={!!deletingProject}
        onOpenChange={(open) => !open && setDeletingProject(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {deletingProject?.name}?</DialogTitle>
            <DialogDescription>
              All tasks, subtasks, comments, and activity logs in this project
              will be permanently deleted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeletingProject(null)}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Delete Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
