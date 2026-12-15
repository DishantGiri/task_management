"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AtSign,
  Bell,
  BellOff,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  CornerDownRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Link2,
  Loader2,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from "@/components/icons";
import { toast } from "sonner";
import type { Priority, Role, TaskStatus } from "@prisma/client";
import type { TagSummary, TaskDetailData, UserSummary } from "@/types";
import {
  addTaskCommentAction,
  addTaskLinkAction,
  createSubtasksPerMemberAction,
  createTaskAction,
  deleteAttachmentAction,
  deleteTaskAction,
  deleteTaskCommentAction,
  deleteTaskLinkAction,
  duplicateSubtaskAction,
  resolveQaBypassFlagAction,
  toggleCommentReactionAction,
  toggleTaskWatchAction,
  updateTaskAction,
  updateTaskCommentAction,
} from "@/actions/tasks";
import {
  deriveDefaultLinkTitle,
  getTaskLinkKind,
  normalizeTaskLinkUrl,
} from "@/lib/task-links";
import { saveTaskCustomFieldValuesAction } from "@/actions/custom-fields";
import {
  canUserMarkTaskComplete,
  cn,
  formatCompactDate,
  formatFileSize,
  formatRelativeTime,
  getDisplayTaskProgress,
  getServerTodayStr,
  isTaskOverdue,
  validateTaskStatusTransition,
} from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ContextMeetingsBar } from "@/components/meetings/context-meetings-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { ReminderPicker } from "@/components/shared/reminder-picker";
import {
  BlockerPicker,
  type BlockerCandidate,
} from "@/components/tasks/blocker-picker";
import { CollaboratorPicker } from "@/components/tasks/collaborator-picker";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { UserAvatar } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/badges";
import {
  CommentPopCulturePicker,
  CommentReactionsBar,
  RichCommentContent,
} from "@/components/tasks/comment-pop-culture";

interface TaskDetailDrawerProps {
  taskId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserId: string;
  currentUserRole: Role;
  users: UserSummary[];
  tags: TagSummary[];
  allProjectTasks?: BlockerCandidate[];
  onUpdated?: () => void;
}

export function TaskDetailDrawer({
  taskId,
  open,
  onOpenChange,
  currentUserId,
  currentUserRole,
  users,
  tags,
  allProjectTasks = [],
  onUpdated,
}: TaskDetailDrawerProps) {
  const router = useRouter();
  const [task, setTask] = useState<TaskDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Editable draft fields (saved together when "Save Changes" is clicked)
  const [title, setTitle] = useState("");
  const titleTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [description, setDescription] = useState("");
  const [editingDesc, setEditingDesc] = useState(false);
  const [draftStatus, setDraftStatus] = useState<TaskStatus>("TODO");
  const [draftPriority, setDraftPriority] = useState<Priority>("MEDIUM");
  const [draftAssigneeId, setDraftAssigneeId] = useState<string | null>(null);
  const [draftStartDate, setDraftStartDate] = useState("");
  const [draftDueDate, setDraftDueDate] = useState("");
  const [draftCollaboratorIds, setDraftCollaboratorIds] = useState<string[]>([]);
  const [draftTagIds, setDraftTagIds] = useState<string[]>([]);
  const [draftDependencyIds, setDraftDependencyIds] = useState<string[]>([]);

  // Keep editable task title textarea auto-sized so long titles wrap and show in full
  useEffect(() => {
    const el = titleTextareaRef.current;
    if (!el) return;

    const resize = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };

    resize();
    const rafId = requestAnimationFrame(resize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(resize);
      observer.observe(el);
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [title, open, loading, task?.id]);

  // Subtask quick add
  const [showSubtaskForm, setShowSubtaskForm] = useState(false);
  const [subTitle, setSubTitle] = useState("");
  const [subDescription, setSubDescription] = useState("");
  const [subAssigneeId, setSubAssigneeId] = useState<string>("");
  const [subPriority, setSubPriority] = useState<Priority>("MEDIUM");
  const [subDueDate, setSubDueDate] = useState("");
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [splittingSubtasks, setSplittingSubtasks] = useState(false);
  const [duplicatingSubtaskId, setDuplicatingSubtaskId] = useState<string | null>(null);
  const [updatingSubAssigneeId, setUpdatingSubAssigneeId] = useState<string | null>(null);
  const [subStatusFilter, setSubStatusFilter] = useState<string>("ALL");
  const [subAssigneeFilter, setSubAssigneeFilter] = useState<string>("ALL");
  const [pendingDeleteSubtask, setPendingDeleteSubtask] = useState<{
    id: string;
    taskKey: string;
    title: string;
    status: TaskStatus;
  } | null>(null);
  const [deletingSubtask, setDeletingSubtask] = useState(false);

  // Comment & drawer subsection state
  const [activeSection, setActiveSection] = useState<"details" | "comments">(
    "details"
  );
  const [commentText, setCommentText] = useState("");
  const [pendingCommentMedia, setPendingCommentMedia] = useState<
    | { type: "gif"; url: string; label: string }
    | { type: "sticker"; url: string; label: string }
    | null
  >(null);
  const [postingComment, setPostingComment] = useState(false);
  const [showMentionList, setShowMentionList] = useState(false);
  const [showCommentLinkBox, setShowCommentLinkBox] = useState(false);
  const [commentLinkUrl, setCommentLinkUrl] = useState("");
  const [commentLinkLabel, setCommentLinkLabel] = useState("");
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    authorName: string;
  } | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [savingCommentEdit, setSavingCommentEdit] = useState(false);
  const [togglingWatch, setTogglingWatch] = useState(false);
  const [draftCustomFields, setDraftCustomFields] = useState<
    Record<string, string>
  >({});
  const [savingCustomFields, setSavingCustomFields] = useState(false);

  // File upload, links & preview state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [isDraggingAttachment, setIsDraggingAttachment] = useState(false);
  const attachmentDragDepthRef = useRef(0);
  const [showAddLinkForm, setShowAddLinkForm] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [addingLink, setAddingLink] = useState(false);

  // Subtask inline link & attachment quick actions
  const subFileInputRef = useRef<HTMLInputElement>(null);
  const subFileTargetIdRef = useRef<string | null>(null);
  const [uploadingSubFileId, setUploadingSubFileId] = useState<string | null>(null);
  const [draggingSubtaskId, setDraggingSubtaskId] = useState<string | null>(null);
  const [subLinkTargetId, setSubLinkTargetId] = useState<string | null>(null);
  const [subLinkUrl, setSubLinkUrl] = useState("");
  const [subLinkTitle, setSubLinkTitle] = useState("");
  const [addingSubLink, setAddingSubLink] = useState(false);

  const [previewAttachment, setPreviewAttachment] = useState<{
    id: string;
    fileName: string;
    fileUrl: string;
    mimeType: string;
    fileSize: number;
    uploadedBy?: { name: string } | null;
  } | null>(null);
  const [previewTextContent, setPreviewTextContent] = useState<string | null>(
    null
  );
  const [loadingPreviewText, setLoadingPreviewText] = useState(false);

  const openAttachmentPreview = async (att: {
    id: string;
    fileName: string;
    fileUrl: string;
    mimeType: string;
    fileSize: number;
    uploadedBy?: { name: string } | null;
  }) => {
    setPreviewAttachment(att);
    setPreviewTextContent(null);
    const mime = (att.mimeType || "").toLowerCase();
    if (
      mime === "text/plain" ||
      mime === "text/csv" ||
      mime === "application/json" ||
      att.fileName.toLowerCase().endsWith(".md") ||
      att.fileName.toLowerCase().endsWith(".txt")
    ) {
      setLoadingPreviewText(true);
      try {
        const res = await fetch(`${att.fileUrl}?preview=1`);
        if (res.ok) {
          setPreviewTextContent(await res.text());
        }
      } catch {
        setPreviewTextContent("Unable to load text preview.");
      } finally {
        setLoadingPreviewText(false);
      }
    }
  };

  // Delete dialog
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [resolvingFlag, setResolvingFlag] = useState(false);
  const [blockedSaveWarning, setBlockedSaveWarning] = useState<
    { taskKey: string; title: string }[] | null
  >(null);
  const needsBoardRefreshRef = useRef(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && needsBoardRefreshRef.current) {
      needsBoardRefreshRef.current = false;
      onUpdated?.();
      router.refresh();
    }
    onOpenChange(nextOpen);
  };

  const syncDraftFromTask = useCallback((data: TaskDetailData) => {
    setTitle(data.title);
    setDescription(data.description || "");
    setDraftStatus(data.status);
    setDraftPriority(data.priority);
    setDraftAssigneeId(data.assigneeId || null);
    setSubAssigneeId(data.assigneeId || "");
    setDraftStartDate(data.startDate ? data.startDate.slice(0, 10) : "");
    setDraftDueDate(data.dueDate ? data.dueDate.slice(0, 10) : "");
    setDraftCollaboratorIds(data.collaborators.map((c) => c.user.id));
    setDraftTagIds(data.tags.map((t) => t.tag.id));
    setDraftDependencyIds(data.dependencies.map((d) => d.dependsOnId));
    const cfMap: Record<string, string> = {};
    for (const v of data.customFieldValues || []) {
      cfMap[v.fieldId] = v.value;
    }
    setDraftCustomFields(cfMap);
  }, []);

  const loadTask = useCallback(
    async (
      id: string,
      options?: { silent?: boolean; preserveDraft?: boolean }
    ) => {
      if (!options?.silent) {
        setLoading(true);
      }
      try {
        const res = await fetch(`/api/tasks/${id}`, { cache: "no-store" });
        if (!res.ok) {
          toast.error("Could not load task details");
          if (!options?.silent) setTask(null);
          return;
        }
        const json = await res.json();
        setTask(json.data);
        if (!options?.preserveDraft) {
          syncDraftFromTask(json.data);
        }
      } catch {
        toast.error("Failed to fetch task details");
      } finally {
        if (!options?.silent) {
          setLoading(false);
        }
      }
    },
    [syncDraftFromTask]
  );

  useEffect(() => {
    if (open && taskId) {
      needsBoardRefreshRef.current = false;
      setActiveSection("details");
      loadTask(taskId);
      setEditingDesc(false);
      setShowSubtaskForm(false);
      setShowAddLinkForm(false);
      setLinkUrl("");
      setLinkTitle("");
      setSubLinkTargetId(null);
      setSubLinkUrl("");
      setSubLinkTitle("");
    }
  }, [open, taskId, loadTask]);

  // Live-refresh the open drawer if a teammate updates/deletes this ticket or its subtasks
  useEffect(() => {
    if (!open || !task) return;
    const onTaskEvent = (event: Event) => {
      const ev = (
        event as CustomEvent<{
          action: "created" | "updated" | "deleted";
          taskId: string;
          parentId?: string | null;
          actorId: string;
        }>
      ).detail;
      if (!ev || ev.actorId === currentUserId) return;

      const affectsOpenTask =
        ev.taskId === task.id ||
        ev.parentId === task.id ||
        (task.parentId !== null && ev.taskId === task.parentId);

      if (!affectsOpenTask) return;

      if (ev.action === "deleted" && ev.taskId === task.id) {
        toast.info("This task was deleted by a teammate");
        onOpenChange(false);
        return;
      }

      void loadTask(task.id, { silent: true, preserveDraft: true });
    };

    window.addEventListener("meridian:task-event", onTaskEvent);
    return () => window.removeEventListener("meridian:task-event", onTaskEvent);
  }, [open, task, currentUserId, loadTask, onOpenChange]);

  const isProjectManager = Boolean(
    task &&
      (task.project.managerId === currentUserId || task.project.isProjectLead)
  );

  const canFullEdit =
    currentUserRole === "ADMIN" ||
    currentUserRole === "MANAGER" ||
    isProjectManager ||
    (task?.parentId !== null &&
      (task?.assigneeId === currentUserId ||
        task?.creatorId === currentUserId));

  const currentUserSummary = users.find((u) => u.id === currentUserId);
  const canMarkComplete =
    isProjectManager ||
    canUserMarkTaskComplete({
      role: currentUserRole,
      designation: currentUserSummary?.designation,
      departmentName: currentUserSummary?.department?.name,
    });

  const canUpdateStatus =
    canFullEdit ||
    canMarkComplete ||
    task?.assigneeId === currentUserId ||
    task?.collaborators.some((c) => c.user.id === currentUserId);

  const canDeleteAttachment =
    currentUserRole === "ADMIN" ||
    currentUserRole === "MANAGER" ||
    isProjectManager ||
    task?.assigneeId === currentUserId ||
    task?.parent?.assigneeId === currentUserId;

  const canAttachToCurrentTask = Boolean(
    task &&
      (task.parentId === null ||
        isProjectManager ||
        currentUserRole === "ADMIN" ||
        currentUserRole === "MANAGER" ||
        canMarkComplete ||
        task.assigneeId === currentUserId ||
        task.creatorId === currentUserId ||
        task.parent?.assigneeId === currentUserId ||
        task.assigneeId === null)
  );

  const arraysEqual = (a: string[], b: string[]) => {
    if (a.length !== b.length) return false;
    const sa = [...a].sort();
    const sb = [...b].sort();
    return sa.every((v, i) => v === sb[i]);
  };

  const origStartDate = task?.startDate ? task.startDate.slice(0, 10) : "";
  const origDueDate = task?.dueDate ? task.dueDate.slice(0, 10) : "";
  const origCollaboratorIds = task ? task.collaborators.map((c) => c.user.id) : [];
  const origTagIds = task ? task.tags.map((t) => t.tag.id) : [];
  const origDependencyIds = task ? task.dependencies.map((d) => d.dependsOnId) : [];

  const hasUnsavedChanges = Boolean(
    task &&
      (draftStatus !== task.status ||
        (canFullEdit &&
          (title.trim() !== task.title ||
            (description || "") !== (task.description || "") ||
            draftPriority !== task.priority ||
            (draftAssigneeId || null) !== (task.assigneeId || null) ||
            draftStartDate !== origStartDate ||
            draftDueDate !== origDueDate ||
            !arraysEqual(draftCollaboratorIds, origCollaboratorIds) ||
            !arraysEqual(draftTagIds, origTagIds) ||
            !arraysEqual(draftDependencyIds, origDependencyIds))))
  );

  const handleDiscardChanges = () => {
    if (!task) return;
    syncDraftFromTask(task);
    setEditingDesc(false);
  };

  const handleSaveChanges = async (forceBlockedOverride = false) => {
    if (!task || !hasUnsavedChanges) return;

    const patch: Record<string, unknown> = {};
    const isAdminOrManager =
      currentUserRole === "ADMIN" ||
      currentUserRole === "MANAGER" ||
      isProjectManager;

    if (draftStatus !== task.status) {
      const incompleteSubtasks = task.subtasks.filter(
        (s) => s.status !== "DONE"
      ).length;
      const openBlockers = task.dependencies
        .filter(
          (d) =>
            draftDependencyIds.includes(d.dependsOnId) &&
            d.dependsOn.status !== "DONE"
        )
        .map((d) => ({
          taskKey: d.dependsOn.taskKey,
          title: d.dependsOn.title,
        }));
      const incompleteBlockers = openBlockers.map((b) => b.taskKey);

      const transitionError = validateTaskStatusTransition({
        currentStatus: task.status,
        nextStatus: draftStatus,
        isSubtask: Boolean(task.parentId),
        totalSubtasks: task.subtasks.length,
        incompleteSubtasks,
        canMarkComplete,
        hasAssignee: Boolean(draftAssigneeId),
        incompleteBlockers:
          isAdminOrManager && forceBlockedOverride ? [] : incompleteBlockers,
      });
      if (transitionError) {
        // For Admin/Manager moving a blocked task to In Review/Done, prompt confirmation instead of silent block
        if (
          isAdminOrManager &&
          !forceBlockedOverride &&
          openBlockers.length > 0 &&
          (draftStatus === "IN_REVIEW" || draftStatus === "DONE")
        ) {
          setBlockedSaveWarning(openBlockers);
          return;
        }
        toast.error(transitionError);
        return;
      }

      // Prompt confirmation warning whenever moving a blocked task out of To Do
      if (
        !forceBlockedOverride &&
        openBlockers.length > 0 &&
        draftStatus !== "TODO"
      ) {
        setBlockedSaveWarning(openBlockers);
        return;
      }

      patch.status = draftStatus;
      if (forceBlockedOverride && isAdminOrManager) {
        patch.forceBlockedOverride = true;
      }
    }

    if (canFullEdit) {
      const trimmedTitle = title.trim();
      if (trimmedTitle.length < 2) {
        toast.error("Title must be at least 2 characters.");
        return;
      }
      if (trimmedTitle.length > 200) {
        toast.error("Title must be 200 characters or fewer.");
        return;
      }
      if (trimmedTitle !== task.title) {
        patch.title = trimmedTitle;
      }
      if ((description || "") !== (task.description || "")) {
        patch.description = description;
      }
      if (draftPriority !== task.priority) {
        patch.priority = draftPriority;
      }
      if ((draftAssigneeId || null) !== (task.assigneeId || null)) {
        patch.assigneeId = draftAssigneeId || null;
      }
      if (draftStartDate !== origStartDate) {
        if (draftStartDate && draftStartDate < todayStr) {
          toast.error("Start date cannot be in the past.");
          return;
        }
        patch.startDate = draftStartDate || null;
      }
      if (draftDueDate !== origDueDate) {
        if (draftStartDate && draftDueDate && draftDueDate < draftStartDate) {
          toast.error("Due date cannot be earlier than start date.");
          return;
        }
        patch.dueDate = draftDueDate || null;
      }
      if (!arraysEqual(draftCollaboratorIds, origCollaboratorIds)) {
        patch.collaboratorIds = draftCollaboratorIds.filter(
          (id) => id !== draftAssigneeId
        );
      }
      if (!arraysEqual(draftTagIds, origTagIds)) {
        patch.tagIds = draftTagIds;
      }
      if (!arraysEqual(draftDependencyIds, origDependencyIds)) {
        patch.dependencyIds = draftDependencyIds;
      }
    }

    if (Object.keys(patch).length === 0) return;

    setSaving(true);
    const res = await updateTaskAction({ id: task.id, ...patch });
    setSaving(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setEditingDesc(false);
    toast.success("Changes saved");
    await loadTask(task.id, { silent: true });
    needsBoardRefreshRef.current = true;
  };

  const handleSubtaskStatusToggle = async (
    subtaskId: string,
    currentStatus: TaskStatus
  ) => {
    const nextStatus: TaskStatus =
      currentStatus === "TODO"
        ? "IN_PROGRESS"
        : currentStatus === "DONE"
        ? "TODO"
        : "DONE";
    const res = await updateTaskAction({ id: subtaskId, status: nextStatus });
    if (res.error) {
      toast.error(res.error);
      return;
    }
    if (currentStatus === "TODO") {
      toast.success("Subtask started (In Progress)");
    }
    if (task) await loadTask(task.id, { silent: true, preserveDraft: true });
    needsBoardRefreshRef.current = true;
  };

  const handleSubtaskStatusChange = async (
    subtaskId: string,
    nextStatus: TaskStatus
  ) => {
    const sub = task?.subtasks.find((s) => s.id === subtaskId);
    if (sub) {
      const transitionError = validateTaskStatusTransition({
        currentStatus: sub.status,
        nextStatus,
        isSubtask: true,
        totalSubtasks: 0,
        incompleteSubtasks: 0,
        canMarkComplete: true,
        hasAssignee: Boolean(sub.assignee),
      });
      if (transitionError) {
        toast.error(transitionError);
        return;
      }
    }
    const res = await updateTaskAction({ id: subtaskId, status: nextStatus });
    if (res.error) {
      toast.error(res.error);
      return;
    }
    if (task) await loadTask(task.id, { silent: true, preserveDraft: true });
    needsBoardRefreshRef.current = true;
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task) return;
    const trimmedTitle = subTitle.trim();
    if (trimmedTitle.length < 2) {
      toast.error("Subtask title must be at least 2 characters.");
      return;
    }
    if (trimmedTitle.length > 200) {
      toast.error("Subtask title must be 200 characters or fewer.");
      return;
    }
    setAddingSubtask(true);
    const res = await createTaskAction({
      title: trimmedTitle,
      description: subDescription.trim() || null,
      projectId: task.projectId,
      parentId: task.id,
      status: "TODO",
      priority: subPriority,
      assigneeId:
        subAssigneeId && subAssigneeId !== "__unassigned__"
          ? subAssigneeId
          : null,
      dueDate: subDueDate || null,
      collaboratorIds: [],
      tagIds: [],
      dependencyIds: [],
    });
    setAddingSubtask(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Subtask ${res.taskKey} added`);
    setSubTitle("");
    setSubDescription("");
    setSubAssigneeId(draftAssigneeId || task.assigneeId || "");
    setSubPriority("MEDIUM");
    setSubDueDate("");
    setShowSubtaskForm(false);
    await loadTask(task.id, { silent: true, preserveDraft: true });
    needsBoardRefreshRef.current = true;
  };

  const handleSubtaskAssigneeChange = async (
    subtaskId: string,
    nextAssigneeId: string | null
  ) => {
    if (!task) return;
    setUpdatingSubAssigneeId(subtaskId);
    const res = await updateTaskAction({
      id: subtaskId,
      assigneeId: nextAssigneeId,
    });
    setUpdatingSubAssigneeId(null);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    const assigneeName = nextAssigneeId
      ? users.find((u) => u.id === nextAssigneeId)?.name ?? "member"
      : "Unassigned";
    toast.success(`Subtask assignee updated to ${assigneeName}`);
    await loadTask(task.id, { silent: true, preserveDraft: true });
    needsBoardRefreshRef.current = true;
  };

  const handleDuplicateSubtask = async (subtaskId: string) => {
    if (!task || duplicatingSubtaskId) return;
    setDuplicatingSubtaskId(subtaskId);
    const res = await duplicateSubtaskAction(subtaskId);
    setDuplicatingSubtaskId(null);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Subtask ${res.taskKey} duplicated`);
    await loadTask(task.id, { silent: true, preserveDraft: true });
    needsBoardRefreshRef.current = true;
  };

  const handleSplitSubtasksForMembers = async (assigneeIds: string[]) => {
    if (!task || assigneeIds.length === 0 || splittingSubtasks) return;
    setSplittingSubtasks(true);
    const res = await createSubtasksPerMemberAction({
      parentTaskId: task.id,
      assigneeIds,
    });
    setSplittingSubtasks(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    const createdCount = res.count ?? assigneeIds.length;
    toast.success(
      `Created ${createdCount} individual subtask${createdCount === 1 ? "" : "s"}`
    );
    await loadTask(task.id, { silent: true, preserveDraft: true });
    needsBoardRefreshRef.current = true;
  };

  const handleConfirmDeleteSubtask = async () => {
    if (!pendingDeleteSubtask) return;
    setDeletingSubtask(true);
    const res = await deleteTaskAction(pendingDeleteSubtask.id);
    setDeletingSubtask(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Subtask ${pendingDeleteSubtask.taskKey} removed`);
    setPendingDeleteSubtask(null);
    if (task) await loadTask(task.id, { silent: true, preserveDraft: true });
    needsBoardRefreshRef.current = true;
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const mediaToken = pendingCommentMedia
      ? pendingCommentMedia.type === "gif"
        ? `[gif:${pendingCommentMedia.url}|${pendingCommentMedia.label}]`
        : `[sticker:${pendingCommentMedia.url}|${pendingCommentMedia.label}]`
      : "";
    const composedContent = [commentText.trim(), mediaToken]
      .filter(Boolean)
      .join("\n");
    if (!task || !composedContent) return;
    setPostingComment(true);
    const res = await addTaskCommentAction({
      taskId: task.id,
      content: composedContent,
      parentId: replyingTo?.id || null,
    });
    setPostingComment(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setCommentText("");
    setPendingCommentMedia(null);
    setReplyingTo(null);
    setShowMentionList(false);
    await loadTask(task.id, { silent: true, preserveDraft: true });
    needsBoardRefreshRef.current = true;
  };

  const handleToggleCommentReaction = async (
    commentId: string,
    emoji: string
  ) => {
    if (!task) return;
    const currentUserName = currentUserSummary?.name || "You";

    // Optimistic update
    setTask((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        comments: prev.comments.map((c) => {
          if (c.id !== commentId) return c;
          const reactions = c.reactions || [];
          const exists = reactions.some(
            (r) => r.userId === currentUserId && r.emoji === emoji
          );
          return {
            ...c,
            reactions: exists
              ? reactions.filter(
                  (r) => !(r.userId === currentUserId && r.emoji === emoji)
                )
              : [
                  ...reactions,
                  {
                    id: `opt-${Date.now()}`,
                    emoji,
                    userId: currentUserId,
                    user: { id: currentUserId, name: currentUserName },
                  },
                ],
          };
        }),
      };
    });

    const res = await toggleCommentReactionAction(commentId, emoji);
    if (res.error) {
      toast.error(res.error);
      await loadTask(task.id, { silent: true, preserveDraft: true });
    }
  };

  const handleSaveCommentEdit = async (commentId: string) => {
    if (!task || !editingCommentText.trim()) return;
    setSavingCommentEdit(true);
    const res = await updateTaskCommentAction({
      id: commentId,
      content: editingCommentText.trim(),
    });
    setSavingCommentEdit(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Comment updated");
    setEditingCommentId(null);
    setEditingCommentText("");
    await loadTask(task.id, { silent: true, preserveDraft: true });
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!task) return;
    const res = await deleteTaskCommentAction(commentId);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Comment deleted");
    await loadTask(task.id, { silent: true, preserveDraft: true });
    needsBoardRefreshRef.current = true;
  };

  const handleToggleWatch = async () => {
    if (!task || togglingWatch) return;
    setTogglingWatch(true);
    const res = await toggleTaskWatchAction(task.id);
    setTogglingWatch(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(
      res.watching ? "You are now watching this task" : "Stopped watching task"
    );
    await loadTask(task.id, { silent: true, preserveDraft: true });
  };

  const handleSaveCustomFields = async () => {
    if (!task || !task.customFields?.length) return;
    setSavingCustomFields(true);
    const payload = task.customFields.map((f) => ({
      fieldId: f.id,
      value: draftCustomFields[f.id] ?? "",
    }));
    const res = await saveTaskCustomFieldValuesAction(task.id, payload);
    setSavingCustomFields(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Custom fields saved");
    await loadTask(task.id, { silent: true, preserveDraft: true });
  };

  const uploadFilesToTask = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length || !task || !canAttachToCurrentTask) return;

    const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024; // 10 MB
    setUploadingFile(true);
    try {
      for (const file of files) {
        if (file.size > MAX_ATTACHMENT_SIZE) {
          toast.error(
            `"${file.name}" (${formatFileSize(file.size)}) exceeds the 10 MB file size limit.`
          );
          continue;
        }

        const formData = new FormData();
        formData.append("file", file);
        formData.append("taskId", task.id);

        const res = await fetch("/api/attachments", {
          method: "POST",
          body: formData,
        });

        if (res.status === 413) {
          toast.error(
            `"${file.name}" exceeds the 10 MB file size limit. Please upload a smaller file.`
          );
          continue;
        }

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(json.error || `Failed to upload ${file.name}`);
          continue;
        }
        toast.success(`Uploaded ${file.name}`);
        if (json.data) {
          setTask((prev) =>
            prev
              ? {
                  ...prev,
                  attachments: [json.data, ...prev.attachments],
                }
              : prev
          );
        } else {
          await loadTask(task.id, { silent: true, preserveDraft: true });
        }
        needsBoardRefreshRef.current = true;
      }
    } catch {
      toast.error(
        "Failed to upload file. Please check your connection and ensure the file is under 10 MB."
      );
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) {
      await uploadFilesToTask(e.target.files);
    }
  };

  const handleDeleteAttachment = async (attId: string) => {
    const res = await deleteAttachmentAction(attId);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Attachment deleted");
    setTask((prev) =>
      prev
        ? {
            ...prev,
            attachments: prev.attachments.filter((a) => a.id !== attId),
          }
        : prev
    );
    needsBoardRefreshRef.current = true;
  };

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !linkUrl.trim()) return;
    setAddingLink(true);
    const res = await addTaskLinkAction({
      taskId: task.id,
      url: linkUrl,
      title: linkTitle,
    });
    setAddingLink(false);
    if (res.error || !res.data) {
      toast.error(res.error || "Failed to add link");
      return;
    }
    const added = res.data;
    toast.success(`Added link "${added.title}"`);
    setLinkUrl("");
    setLinkTitle("");
    setShowAddLinkForm(false);
    setTask((prev) =>
      prev
        ? {
            ...prev,
            links: [added, ...(prev.links || [])],
          }
        : prev
    );
    needsBoardRefreshRef.current = true;
  };

  const handleDeleteLink = async (linkId: string) => {
    const res = await deleteTaskLinkAction(linkId);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Link removed");
    setTask((prev) =>
      prev
        ? {
            ...prev,
            links: (prev.links || []).filter((l) => l.id !== linkId),
          }
        : prev
    );
    needsBoardRefreshRef.current = true;
  };

  const uploadFilesToSubtask = async (
    targetSubId: string,
    fileList: FileList | File[]
  ) => {
    const files = Array.from(fileList);
    if (!files.length || !targetSubId || !task) return;

    const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;
    setUploadingSubFileId(targetSubId);
    try {
      for (const file of files) {
        if (file.size > MAX_ATTACHMENT_SIZE) {
          toast.error(
            `"${file.name}" (${formatFileSize(file.size)}) exceeds the 10 MB file size limit.`
          );
          continue;
        }

        const formData = new FormData();
        formData.append("file", file);
        formData.append("taskId", targetSubId);

        const res = await fetch("/api/attachments", {
          method: "POST",
          body: formData,
        });

        if (res.status === 413) {
          toast.error(
            `"${file.name}" exceeds the 10 MB file size limit. Please upload a smaller file.`
          );
          continue;
        }

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(json.error || `Failed to upload ${file.name}`);
          continue;
        }

        toast.success(`Uploaded ${file.name}`);
        if (json.data) {
          const uploaded = json.data;
          setTask((prev) =>
            prev
              ? {
                  ...prev,
                  subtasks: prev.subtasks.map((s) =>
                    s.id === targetSubId
                      ? {
                          ...s,
                          attachments: [
                            {
                              id: uploaded.id,
                              fileName: uploaded.fileName,
                              fileUrl: uploaded.fileUrl,
                              mimeType: uploaded.mimeType,
                              fileSize: uploaded.fileSize,
                              uploadedById: currentUserId,
                            },
                            ...(s.attachments || []),
                          ],
                          _count: {
                            subtasks: s._count?.subtasks ?? 0,
                            comments: s._count?.comments ?? 0,
                            attachments: (s._count?.attachments ?? 0) + 1,
                            links: s._count?.links ?? 0,
                          },
                        }
                      : s
                  ),
                }
              : prev
          );
        } else {
          await loadTask(task.id, { silent: true, preserveDraft: true });
        }
        needsBoardRefreshRef.current = true;
      }
    } catch {
      toast.error(
        "Failed to upload file. Please check your connection and ensure the file is under 10 MB."
      );
    } finally {
      setUploadingSubFileId(null);
      subFileTargetIdRef.current = null;
      if (subFileInputRef.current) subFileInputRef.current.value = "";
    }
  };

  const handleSubtaskFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const targetSubId = subFileTargetIdRef.current;
    if (e.target.files?.length && targetSubId) {
      await uploadFilesToSubtask(targetSubId, e.target.files);
    }
  };

  const handleAddSubtaskLink = async (
    e: React.FormEvent,
    targetSubId: string
  ) => {
    e.preventDefault();
    if (!subLinkUrl.trim()) return;
    setAddingSubLink(true);
    const res = await addTaskLinkAction({
      taskId: targetSubId,
      url: subLinkUrl,
      title: subLinkTitle,
    });
    setAddingSubLink(false);
    if (res.error || !res.data) {
      toast.error(res.error || "Failed to add link");
      return;
    }
    const added = res.data;
    toast.success(`Added link "${added.title}" to subtask`);
    setSubLinkTargetId(null);
    setSubLinkUrl("");
    setSubLinkTitle("");
    setTask((prev) =>
      prev
        ? {
            ...prev,
            subtasks: prev.subtasks.map((s) =>
              s.id === targetSubId
                ? {
                    ...s,
                    links: [
                      {
                        id: added.id,
                        title: added.title,
                        url: added.url,
                        addedById: currentUserId,
                      },
                      ...(s.links || []),
                    ],
                    _count: {
                      subtasks: s._count?.subtasks ?? 0,
                      comments: s._count?.comments ?? 0,
                      attachments: s._count?.attachments ?? 0,
                      links: (s._count?.links ?? 0) + 1,
                    },
                  }
                : s
            ),
          }
        : prev
    );
    needsBoardRefreshRef.current = true;
  };

  const handleDeleteSubtaskLink = async (subId: string, linkId: string) => {
    const res = await deleteTaskLinkAction(linkId);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Link removed");
    setTask((prev) =>
      prev
        ? {
            ...prev,
            subtasks: prev.subtasks.map((s) =>
              s.id === subId
                ? {
                    ...s,
                    links: (s.links || []).filter((l) => l.id !== linkId),
                    _count: {
                      subtasks: s._count?.subtasks ?? 0,
                      comments: s._count?.comments ?? 0,
                      attachments: s._count?.attachments ?? 0,
                      links: Math.max(0, (s._count?.links ?? 1) - 1),
                    },
                  }
                : s
            ),
          }
        : prev
    );
    needsBoardRefreshRef.current = true;
  };

  const handleDeleteTask = async () => {
    if (!task) return;
    setDeleting(true);
    const res = await deleteTaskAction(task.id);
    setDeleting(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Deleted ${task.taskKey}`);
    setConfirmDelete(false);
    onOpenChange(false);
    onUpdated?.();
    router.refresh();
  };

  const toggleCollaborator = (uid: string) => {
    setDraftCollaboratorIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleDepartmentCollaborators = (deptUserIds: string[]) => {
    setDraftCollaboratorIds((prev) => {
      const allSelected =
        deptUserIds.length > 0 &&
        deptUserIds.every((id) => prev.includes(id));
      return allSelected
        ? prev.filter((id) => !deptUserIds.includes(id))
        : Array.from(new Set([...prev, ...deptUserIds]));
    });
  };

  const collaboratorDepartments = (() => {
    const map = new Map<string, { id: string; name: string; userIds: string[] }>();
    for (const u of users) {
      if (u.id === draftAssigneeId) continue;
      if (u.department?.id && u.department?.name) {
        const entry = map.get(u.department.id);
        if (entry) entry.userIds.push(u.id);
        else
          map.set(u.department.id, {
            id: u.department.id,
            name: u.department.name,
            userIds: [u.id],
          });
      }
    }
    return Array.from(map.values());
  })();

  const toggleTag = (tagId: string) => {
    setDraftTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const toggleDependency = (depId: string) => {
    setDraftDependencyIds((prev) =>
      prev.includes(depId) ? prev.filter((id) => id !== depId) : [...prev, depId]
    );
  };

  const insertMention = (name: string) => {
    const first = name.split(" ")[0];
    setCommentText((prev) => `${prev}${prev.endsWith(" ") || prev === "" ? "" : " "}@${first} `);
    setShowMentionList(false);
  };

  const insertCommentLink = (rawUrl: string, rawLabel?: string) => {
    const normalized = normalizeTaskLinkUrl(rawUrl);
    if ("error" in normalized) {
      toast.error(normalized.error);
      return;
    }
    const cleanLabel = (
      (rawLabel || "").trim() || deriveDefaultLinkTitle(normalized.url)
    ).replace(/[\[\]\r\n]/g, "");
    const token = `[${cleanLabel}](${normalized.url})`;
    setCommentText(
      (prev) => `${prev}${prev.endsWith(" ") || prev === "" ? "" : " "}${token} `
    );
    setCommentLinkUrl("");
    setCommentLinkLabel("");
    setShowCommentLinkBox(false);
  };

  const mentionableTaskLinks = (() => {
    if (!task) return [];
    const seen = new Set<string>();
    const list: { id: string; title: string; url: string; source?: string }[] = [];
    for (const l of task.links || []) {
      if (!seen.has(l.url)) {
        seen.add(l.url);
        list.push({ id: l.id, title: l.title, url: l.url });
      }
    }
    for (const sub of task.subtasks || []) {
      for (const l of sub.links || []) {
        if (!seen.has(l.url)) {
          seen.add(l.url);
          list.push({
            id: l.id,
            title: l.title,
            url: l.url,
            source: sub.taskKey,
          });
        }
      }
    }
    return list;
  })();

  const completedSubtasks =
    task?.subtasks.filter((s) => s.status === "DONE").length ?? 0;
  const totalSubtasks = task?.subtasks.length ?? 0;
  const todayStr = getServerTodayStr();

  return (
    <>
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent side="right" className="p-0 flex flex-col" hideClose>
          <SheetTitle className="sr-only">Task Details</SheetTitle>

          {loading || !task ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-[#B55E27]" />
            </div>
          ) : (
            <>
              {/* Drawer Header */}
              <div className="flex items-center justify-between gap-3 border-b border-[#EAECF0] px-6 py-3.5 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: task.project.color }}
                  />
                  <span className="text-xs font-medium text-[#737987] truncate">
                    {task.project.name}
                  </span>
                  <span className="text-[#D1D5DB]">/</span>
                  <span className="font-mono text-xs font-semibold text-[#20232B]">
                    {task.taskKey}
                  </span>
                  {saving && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#737987] ml-2">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Saving
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {(() => {
                    const isWatching = (task.watchers || []).some(
                      (w) => w.userId === currentUserId
                    );
                    const watchCount = (task.watchers || []).length;
                    return (
                      <Button
                        type="button"
                        variant={isWatching ? "secondary" : "ghost"}
                        size="sm"
                        disabled={togglingWatch}
                        onClick={handleToggleWatch}
                        title={
                          isWatching
                            ? "Click to stop watching task updates"
                            : "Watch this task to receive update notifications"
                        }
                        className={cn(
                          "h-7 gap-1.5 px-2.5 text-[11px] font-medium",
                          isWatching
                            ? "bg-[#FBF2EC] text-[#9E4F1E] hover:bg-[#E4E2FF]"
                            : "text-[#737987] hover:text-[#20232B]"
                        )}
                      >
                        {isWatching ? (
                          <Bell className="h-3.5 w-3.5" />
                        ) : (
                          <BellOff className="h-3.5 w-3.5" />
                        )}
                        {isWatching ? "Watching" : "Watch"}
                        {watchCount > 0 && (
                          <span className="rounded-full bg-white/80 px-1.5 text-[10px] font-semibold">
                            {watchCount}
                          </span>
                        )}
                      </Button>
                    );
                  })()}
                  {canFullEdit && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-[#737987] hover:text-red-600 hover:bg-red-50"
                      onClick={() => setConfirmDelete(true)}
                      title="Delete task"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => handleOpenChange(false)}
                    aria-label="Close drawer"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Linked Task Meetings Launcher & Artifacts */}
              <div className="border-b border-[#EAECF0] px-6 py-2.5 shrink-0 dark:border-white/[0.06]">
                <ContextMeetingsBar
                  projectId={task.projectId}
                  taskId={task.id}
                  defaultTitle={`${task.taskKey}: ${task.title}`}
                  compact
                />
              </div>

              {/* QA Bypass Audit Alert Banner */}
              {task.qaBypassed && task.status === "DONE" && (
                <div className="border-b border-red-200 bg-red-50 px-6 py-3 shrink-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-red-800">
                          Forcefully Marked Done Without QA / Testing
                        </p>
                        <p className="text-[11px] text-red-700/90 mt-0.5">
                          {task.qaBypassReason ||
                            "Closed by Project Manager without QA verification"}
                          {task.qaBypassedBy && (
                            <>
                              {" · "}
                              <strong className="font-semibold">
                                {task.qaBypassedBy.name}
                              </strong>
                            </>
                          )}
                          {task.qaBypassedAt && (
                            <> · {formatRelativeTime(task.qaBypassedAt)}</>
                          )}
                        </p>
                      </div>
                    </div>

                    {currentUserRole === "ADMIN" && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={resolvingFlag}
                          className="h-7 px-2.5 text-[11px] bg-white border-red-300 text-red-700 hover:bg-red-100"
                          onClick={async () => {
                            setResolvingFlag(true);
                            const res = await resolveQaBypassFlagAction(
                              task.id,
                              "REOPEN_FOR_QA"
                            );
                            setResolvingFlag(false);
                            if (res.error) {
                              toast.error(res.error);
                              return;
                            }
                            toast.success("Moved back to In Review / QA");
                            needsBoardRefreshRef.current = true;
                            await loadTask(task.id, { silent: true });
                            router.refresh();
                          }}
                        >
                          <RotateCcw className="h-3 w-3" />
                          Send to QA
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={resolvingFlag}
                          className="h-7 px-2.5 text-[11px] bg-red-600 hover:bg-red-700 text-white"
                          onClick={async () => {
                            setResolvingFlag(true);
                            const res = await resolveQaBypassFlagAction(
                              task.id,
                              "APPROVE"
                            );
                            setResolvingFlag(false);
                            if (res.error) {
                              toast.error(res.error);
                              return;
                            }
                            toast.success("QA bypass flag cleared");
                            needsBoardRefreshRef.current = true;
                            await loadTask(task.id, { silent: true });
                            router.refresh();
                          }}
                        >
                          <Check className="h-3 w-3" />
                          Approve
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Completed By Accountability Strip */}
              {task.status === "DONE" && task.completedBy && (
                <div className="border-b border-emerald-200/80 bg-emerald-50/70 dark:border-emerald-500/25 dark:bg-emerald-950/30 px-6 py-2.5 shrink-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-900 dark:text-emerald-200 truncate">
                        Marked Done by{" "}
                        <strong className="font-semibold">
                          {task.completedBy.name}
                        </strong>
                      </span>
                      <UserAvatar
                        name={task.completedBy.name}
                        avatarUrl={task.completedBy.avatarUrl}
                        size="xs"
                      />
                    </div>
                    {task.completedAt && (
                      <span className="shrink-0 text-[11px] text-emerald-700/90 dark:text-emerald-300/80">
                        {formatRelativeTime(task.completedAt)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Sticky Unsaved Changes Banner */}
              {canUpdateStatus && hasUnsavedChanges && (
                <div className="flex items-center justify-between gap-3 border-b border-[#F2D8C4] bg-[#FBF2EC] px-6 py-2 shrink-0">
                  <span className="text-xs font-medium text-[#9E4F1E]">
                    You have unsaved changes
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      className="h-7 px-2.5 text-xs bg-white"
                      onClick={handleDiscardChanges}
                    >
                      Discard
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={saving}
                      className="h-7 px-3 text-xs"
                      onClick={() => handleSaveChanges(false)}
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Save Changes
                    </Button>
                  </div>
                </div>
              )}

              {/* Sticky Subsection Navigation Bar (Agile Daily Workflow) */}
              <div className="flex items-center gap-1 border-b border-[#EAECF0] bg-[#FAFBFC] px-6 py-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveSection("details")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    activeSection === "details"
                      ? "bg-white text-[#20232B] shadow-subtle border border-[#EAECF0]"
                      : "text-[#737987] hover:text-[#20232B] hover:bg-white/60"
                  )}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Details
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection("comments")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    activeSection === "comments"
                      ? "bg-white text-[#9E4F1E] shadow-subtle border border-[#F2D8C4]"
                      : "text-[#737987] hover:text-[#20232B] hover:bg-white/60"
                  )}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Comments
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.2 text-[10.5px] font-semibold",
                      activeSection === "comments"
                        ? "bg-[#FBF2EC] text-[#9E4F1E]"
                        : "bg-[#EAECF0] text-[#525866]"
                    )}
                  >
                    {task.comments.length}
                  </span>
                </button>
              </div>

              {/* DETAILS SUBSECTION */}
              {activeSection === "details" && (
              <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-5 space-y-6">
                {/* Parent Breadcrumb if subtask */}
                {task.parent && (
                  <button
                    type="button"
                    onClick={() => loadTask(task.parent!.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#EAECF0] bg-[#F7F8FA] px-2.5 py-1 text-xs text-[#525866] hover:text-[#B55E27]"
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    Parent: <span className="font-mono">{task.parent.taskKey}</span>{" "}
                    {task.parent.title}
                  </button>
                )}

                {/* Title */}
                <div>
                  {canFullEdit ? (
                    <textarea
                      ref={titleTextareaRef}
                      rows={1}
                      value={title}
                      maxLength={200}
                      onChange={(e) =>
                        setTitle(e.target.value.replace(/\r?\n/g, " "))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.currentTarget.blur();
                        }
                      }}
                      className="block w-full resize-none overflow-hidden break-words text-[20px] font-semibold leading-snug tracking-tight text-[#20232B] bg-transparent border border-transparent rounded px-1 -mx-1 hover:border-[#EAECF0] focus:border-[#B55E27] focus:bg-white focus:outline-none py-0.5"
                    />
                  ) : (
                    <h2 className="break-words text-[20px] font-semibold leading-snug tracking-tight text-[#20232B]">
                      {task.title}
                    </h2>
                  )}
                </div>

                {/* Metadata Properties Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#EAECF0] bg-[#F7F8FA]/70 p-4">
                  {/* Status */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#737987]">Status</span>
                    <Select
                      value={draftStatus}
                      disabled={!canUpdateStatus}
                      onValueChange={(v) => setDraftStatus(v as TaskStatus)}
                    >
                      <SelectTrigger className="h-8 w-[150px] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="TODO">To Do</SelectItem>
                        <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                        <SelectItem value="IN_REVIEW">In Review / QA</SelectItem>
                        <SelectItem value="DONE">Done</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Priority */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#737987]">Priority</span>
                    <Select
                      value={draftPriority}
                      disabled={!canFullEdit}
                      onValueChange={(v) => setDraftPriority(v as Priority)}
                    >
                      <SelectTrigger className="h-8 w-[150px] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="LOW">Low</SelectItem>
                        <SelectItem value="MEDIUM">Medium</SelectItem>
                        <SelectItem value="HIGH">High</SelectItem>
                        <SelectItem value="URGENT">Urgent</SelectItem>
                        {(currentUserRole === "ADMIN" ||
                          currentUserRole === "MANAGER" ||
                          isProjectManager ||
                          draftPriority === "MAYDAY") && (
                          <SelectItem
                            value="MAYDAY"
                            className="text-red-600 font-semibold"
                          >
                            Mayday (Same-day)
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Primary Assignee */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#737987]">Assignee</span>
                    <Select
                      value={draftAssigneeId || "__unassigned__"}
                      disabled={!canFullEdit}
                      onValueChange={(v) => {
                        const nextAssignee = v === "__unassigned__" ? null : v;
                        setDraftAssigneeId(nextAssignee);
                        if (nextAssignee) {
                          setDraftCollaboratorIds((prev) =>
                            prev.filter((id) => id !== nextAssignee)
                          );
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 w-[150px] text-xs">
                        <SelectValue placeholder="Unassigned" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__unassigned__">Unassigned</SelectItem>
                        {users
                          .filter((u) => {
                            if (u.id === draftAssigneeId) return true;
                            if (
                              task.project.memberIds &&
                              task.project.memberIds.length > 0
                            ) {
                              return task.project.memberIds.includes(u.id);
                            }
                            return true;
                          })
                          .map((u) => (
                            <SelectItem key={u.id} value={u.id}>
                              {u.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Progress */}
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#737987]">Progress</span>
                    <div className="flex items-center gap-2 w-[150px]">
                      <Progress
                        value={getDisplayTaskProgress({
                          status: draftStatus,
                          progress: task.progress,
                          subtasks: task.subtasks,
                        })}
                        className="h-2 flex-1"
                      />
                      <span className="text-xs font-semibold text-[#20232B] w-9 text-right">
                        {getDisplayTaskProgress({
                          status: draftStatus,
                          progress: task.progress,
                          subtasks: task.subtasks,
                        })}
                        %
                      </span>
                    </div>
                  </div>

                  {/* Start Date */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs text-[#737987]">
                      <Calendar className="h-3.5 w-3.5" /> Start
                    </span>
                    <DatePicker
                      minDate={todayStr}
                      disabled={!canFullEdit}
                      value={draftStartDate}
                      placeholder="Set start"
                      align="end"
                      onChange={(val) => {
                        if (val && val < todayStr) {
                          toast.error("Start date cannot be in the past");
                          return;
                        }
                        setDraftStartDate(val);
                        if (val && draftDueDate && draftDueDate < val) {
                          setDraftDueDate("");
                        }
                      }}
                      className="h-8 w-[150px] text-xs"
                    />
                  </div>

                  {/* Due Date */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 text-xs",
                        isTaskOverdue(draftDueDate || null, draftStatus)
                          ? "text-[#EF4444] font-medium"
                          : "text-[#737987]"
                      )}
                    >
                      <Calendar className="h-3.5 w-3.5" /> Due
                    </span>
                    <DatePicker
                      minDate={
                        draftStartDate && draftStartDate > todayStr
                          ? draftStartDate
                          : todayStr
                      }
                      disabled={!canFullEdit}
                      value={draftDueDate}
                      placeholder="Set due"
                      align="end"
                      onChange={setDraftDueDate}
                      className="h-8 w-[150px] text-xs"
                    />
                  </div>

                  {/* Scheduled Reminder (Email & Web App) */}
                  <div className="flex items-center justify-between gap-2 sm:col-span-2 pt-1 border-t border-[#EAECF0]">
                    <span className="text-xs text-[#737987]">
                      Reminder (Email &amp; Web App)
                    </span>
                    <ReminderPicker
                      value={task.reminderAt ?? null}
                      dueDate={draftDueDate || task.dueDate}
                      disabled={!canUpdateStatus}
                      onChange={async (nextIso) => {
                        const res = await updateTaskAction({
                          id: task.id,
                          reminderAt: nextIso,
                        });
                        if (res.error) {
                          toast.error(res.error);
                          return;
                        }
                        setTask((prev) =>
                          prev ? { ...prev, reminderAt: nextIso } : prev
                        );
                        toast.success(
                          nextIso
                            ? "Reminder set (will notify via Email & Web App)"
                            : "Reminder cleared"
                        );
                      }}
                    />
                  </div>
                </div>

                {/* Collaborators & Tags */}
                <div className="space-y-3">
                  {/* Collaborators (searchable popover, strictly scoped to project members) */}
                  <div className="flex flex-wrap items-start gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737987] w-28 pt-1">
                      <Users className="h-3.5 w-3.5" /> Collaborators
                    </span>
                    <CollaboratorPicker
                      candidates={users.filter((u) => {
                        if (u.id === draftAssigneeId) return false;
                        if (task.project.memberIds && task.project.memberIds.length > 0) {
                          return task.project.memberIds.includes(u.id);
                        }
                        return true;
                      })}
                      allUsers={users}
                      selectedIds={draftCollaboratorIds}
                      onChange={setDraftCollaboratorIds}
                      disabled={!canFullEdit}
                    />
                  </div>

                  {/* Tags */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737987] w-28">
                      <Tag className="h-3.5 w-3.5" /> Tags
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 flex-1">
                      {tags.map((tag) => {
                        const active = draftTagIds.includes(tag.id);
                        if (!canFullEdit && !active) return null;
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            disabled={!canFullEdit}
                            onClick={() => toggleTag(tag.id)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                              active
                                ? "border-[#B55E27]/50 bg-[#FBF2EC] text-[#9E4F1E]"
                                : "border-[#EAECF0] bg-white text-[#737987] hover:bg-[#F7F8FA]"
                            )}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: tag.color }}
                            />
                            {tag.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Dependencies (same project, open tasks & subtasks only, searchable) */}
                  <div className="flex flex-wrap items-start gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737987] w-28 pt-1">
                      <Link2 className="h-3.5 w-3.5" /> Blocked by
                    </span>
                    <BlockerPicker
                      projectId={task.projectId}
                      excludeTaskId={task.id}
                      excludeParentId={task.parentId}
                      candidates={allProjectTasks}
                      selectedIds={draftDependencyIds}
                      onToggle={toggleDependency}
                      disabled={!canFullEdit}
                      existingDependencies={task.dependencies}
                    />
                  </div>
                </div>

                {/* Per-Project Custom Fields */}
                {task.customFields && task.customFields.length > 0 && (
                  <div className="space-y-2.5 rounded-lg border border-[#EAECF0] bg-[#FAFBFC] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#737987]">
                        <SlidersHorizontal className="h-3.5 w-3.5 text-[#B55E27]" />
                        Custom Fields
                      </h3>
                      {canUpdateStatus && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={savingCustomFields}
                          onClick={handleSaveCustomFields}
                          className="h-6 px-2.5 text-[11px] bg-white"
                        >
                          {savingCustomFields && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          Save Fields
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {task.customFields.map((field) => {
                        const val = draftCustomFields[field.id] ?? "";
                        return (
                          <div key={field.id} className="space-y-1">
                            <label className="text-[11px] font-medium text-[#525866]">
                              {field.name}
                              {field.required && (
                                <span className="text-red-500 ml-0.5">*</span>
                              )}
                            </label>
                            {field.fieldType === "SELECT" ? (
                              <Select
                                disabled={!canUpdateStatus}
                                value={val || "__empty__"}
                                onValueChange={(v) =>
                                  setDraftCustomFields((prev) => ({
                                    ...prev,
                                    [field.id]: v === "__empty__" ? "" : v,
                                  }))
                                }
                              >
                                <SelectTrigger className="h-8 text-xs bg-white">
                                  <SelectValue placeholder={`Select ${field.name}`} />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__empty__">— None —</SelectItem>
                                  {field.options.map((opt) => (
                                    <SelectItem key={opt} value={opt}>
                                      {opt}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : field.fieldType === "CHECKBOX" ? (
                              <label className="flex h-8 items-center gap-2 rounded-md border border-[#E2E6EE] bg-white px-2.5 text-xs text-[#20232B] cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canUpdateStatus}
                                  checked={val === "true"}
                                  onChange={(e) =>
                                    setDraftCustomFields((prev) => ({
                                      ...prev,
                                      [field.id]: e.target.checked
                                        ? "true"
                                        : "false",
                                    }))
                                  }
                                  className="h-3.5 w-3.5 accent-[#B55E27]"
                                />
                                <span>{val === "true" ? "Yes" : "No"}</span>
                              </label>
                            ) : field.fieldType === "DATE" ? (
                              <DatePicker
                                disabled={!canUpdateStatus}
                                value={val}
                                placeholder={`Pick ${field.name}`}
                                onChange={(nextVal) =>
                                  setDraftCustomFields((prev) => ({
                                    ...prev,
                                    [field.id]: nextVal,
                                  }))
                                }
                                className="h-8 text-xs bg-white"
                              />
                            ) : (
                              <Input
                                type={
                                  field.fieldType === "NUMBER"
                                    ? "number"
                                    : field.fieldType === "URL"
                                    ? "url"
                                    : "text"
                                }
                                disabled={!canUpdateStatus}
                                value={val}
                                placeholder={
                                  field.fieldType === "URL"
                                    ? "https://..."
                                    : `Enter ${field.name}`
                                }
                                onChange={(e) =>
                                  setDraftCustomFields((prev) => ({
                                    ...prev,
                                    [field.id]: e.target.value,
                                  }))
                                }
                                className="h-8 text-xs bg-white"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Description */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#737987]">
                      Description
                    </h3>
                    {canFullEdit && !editingDesc && (
                      <button
                        type="button"
                        onClick={() => setEditingDesc(true)}
                        className="text-xs font-medium text-[#B55E27] hover:text-[#9E4F1E]"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  {editingDesc ? (
                    <div className="space-y-2">
                      <Textarea
                        rows={4}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Add detailed task description..."
                      />
                      <div className="flex items-center justify-between text-[11px] text-[#737987]">
                        <span>Click Save at the top to apply all changes.</span>
                        <button
                          type="button"
                          onClick={() => setEditingDesc(false)}
                          className="font-medium text-[#B55E27] hover:text-[#9E4F1E]"
                        >
                          Done editing
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => canFullEdit && setEditingDesc(true)}
                      className={cn(
                        "rounded-md border border-[#EAECF0] bg-white p-3.5 text-[13px] leading-relaxed text-[#374151] whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
                        canFullEdit && "cursor-text hover:border-[#D1D5DB]"
                      )}
                    >
                      {description || (
                        <span className="text-[#9CA3AF]">
                          No description provided.{" "}
                          {canFullEdit ? "Click to add details." : ""}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Subtasks Section */}
                {!task.parentId && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#737987]">
                          Subtasks
                        </h3>
                        <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                          {completedSubtasks}/{totalSubtasks}
                        </span>
                      </div>
                      {canUpdateStatus && (
                        <div className="flex items-center gap-1.5">
                          {(() => {
                            const assignedSubIds = new Set(
                              task.subtasks
                                .map((s) => s.assigneeId ?? s.assignee?.id)
                                .filter((id): id is string => Boolean(id))
                            );
                            const splitCandidates = Array.from(
                              new Map(
                                [
                                  ...(task.assignee ? [task.assignee] : []),
                                  ...task.collaborators.map((c) => c.user),
                                ].map((u) => [u.id, u])
                              ).values()
                            ).filter((u) => !assignedSubIds.has(u.id));

                            if (
                              task.collaborators.length === 0 ||
                              splitCandidates.length === 0
                            ) {
                              return null;
                            }

                            return (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                disabled={splittingSubtasks}
                                onClick={() =>
                                  handleSplitSubtasksForMembers(
                                    splitCandidates.map((u) => u.id)
                                  )
                                }
                                title="Create 1 individual subtask for each assigned member & collaborator"
                              >
                                {splittingSubtasks ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Users className="h-3.5 w-3.5" />
                                )}
                                Split ({splitCandidates.length})
                              </Button>
                            );
                          })()}
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => {
                              setShowSubtaskForm((prev) => {
                                const next = !prev;
                                if (next) {
                                  const parentAssignee =
                                    draftAssigneeId || task.assigneeId || "";
                                  const memberIds = task.project.memberIds;
                                  const isEligible =
                                    Boolean(parentAssignee) &&
                                    (!memberIds ||
                                      memberIds.length === 0 ||
                                      memberIds.includes(parentAssignee));
                                  setSubAssigneeId(
                                    isEligible ? parentAssignee : ""
                                  );
                                }
                                return next;
                              });
                            }}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Subtask
                          </Button>
                        </div>
                      )}
                    </div>

                    {totalSubtasks > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-3">
                          <Progress
                            value={getDisplayTaskProgress(task)}
                            className="h-1.5 flex-1"
                          />
                          <span className="text-[11px] font-semibold text-[#20232B] shrink-0">
                            {completedSubtasks} of {totalSubtasks} done ({getDisplayTaskProgress(task)}%)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                          <div className="flex flex-wrap items-center gap-2 text-[#737987]">
                            <span className="inline-flex items-center gap-1">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                              {completedSubtasks} Done
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#3B82F6]" />
                              {task.subtasks.filter((s) => s.status === "IN_PROGRESS" || s.status === "IN_REVIEW").length} Active
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                              {task.subtasks.filter((s) => s.status === "TODO").length} To Do
                            </span>
                            {completedSubtasks === totalSubtasks && task.status !== "DONE" && (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Ready for final review
                              </span>
                            )}
                          </div>

                          {totalSubtasks >= 2 && (
                            <div className="flex items-center gap-1.5">
                              <Select
                                value={subStatusFilter}
                                onValueChange={setSubStatusFilter}
                              >
                                <SelectTrigger className="h-6 w-[104px] text-[10.5px] px-2">
                                  <SelectValue placeholder="Status" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="ALL">All Statuses</SelectItem>
                                  <SelectItem value="TODO">To Do</SelectItem>
                                  <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                                  <SelectItem value="IN_REVIEW">In Review</SelectItem>
                                  <SelectItem value="DONE">Done</SelectItem>
                                </SelectContent>
                              </Select>
                              <Select
                                value={subAssigneeFilter}
                                onValueChange={setSubAssigneeFilter}
                              >
                                <SelectTrigger className="h-6 w-[112px] text-[10.5px] px-2">
                                  <SelectValue placeholder="Assignee" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="ALL">All Assignees</SelectItem>
                                  <SelectItem value="UNASSIGNED">Unassigned</SelectItem>
                                  {Array.from(
                                    new Map(
                                      task.subtasks
                                        .filter((s) => s.assignee)
                                        .map((s) => [s.assignee!.id, s.assignee!])
                                    ).values()
                                  ).map((u) => (
                                    <SelectItem key={u.id} value={u.id}>
                                      {u.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Inline Add Subtask Form */}
                    {showSubtaskForm && (
                      <form
                        onSubmit={handleAddSubtask}
                        className="rounded-lg border border-[#B55E27]/30 bg-[#FBF2EC]/30 p-3 space-y-2.5"
                      >
                        <div className="space-y-1">
                          <Input
                            value={subTitle}
                            maxLength={200}
                            onChange={(e) => setSubTitle(e.target.value)}
                            placeholder="Subtask title (e.g., Build hero section)"
                            autoFocus
                          />
                          <div className="flex justify-end text-[10.5px] text-[#737987]">
                            <span
                              className={cn(
                                subTitle.length >= 190 && "text-[#F59E0B] font-medium",
                                subTitle.length >= 200 && "text-[#EF4444] font-medium"
                              )}
                            >
                              {subTitle.length}/200
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <Select
                            value={subAssigneeId || "__unassigned__"}
                            onValueChange={(v) =>
                              setSubAssigneeId(v === "__unassigned__" ? "" : v)
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue placeholder="Assignee (optional)" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__unassigned__">
                                Unassigned
                              </SelectItem>
                              {users
                                .filter((u) => {
                                  if (
                                    task.project.memberIds &&
                                    task.project.memberIds.length > 0
                                  ) {
                                    return task.project.memberIds.includes(u.id);
                                  }
                                  return true;
                                })
                                .map((u) => (
                                  <SelectItem key={u.id} value={u.id}>
                                    {u.name}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>

                          <Select
                            value={subPriority}
                            onValueChange={(v) => setSubPriority(v as Priority)}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="LOW">Low</SelectItem>
                              <SelectItem value="MEDIUM">Medium</SelectItem>
                              <SelectItem value="HIGH">High</SelectItem>
                              <SelectItem value="URGENT">Urgent</SelectItem>
                              {(currentUserRole === "ADMIN" ||
                                currentUserRole === "MANAGER" ||
                                isProjectManager) && (
                                <SelectItem
                                  value="MAYDAY"
                                  className="text-red-600 font-semibold"
                                >
                                  Mayday (Same-day)
                                </SelectItem>
                              )}
                            </SelectContent>
                          </Select>

                          <DatePicker
                            minDate={todayStr}
                            value={subDueDate}
                            placeholder="Due date"
                            align="end"
                            onChange={setSubDueDate}
                            className="h-8 text-xs"
                          />
                        </div>
                        <Textarea
                          value={subDescription}
                          onChange={(e) => setSubDescription(e.target.value)}
                          placeholder="Subtask description, requirements, or acceptance criteria (optional)..."
                          rows={3}
                          className="min-h-[72px] text-xs"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSubDescription("");
                              setShowSubtaskForm(false);
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={addingSubtask || !subTitle.trim()}
                          >
                            {addingSubtask && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            Create Subtask
                          </Button>
                        </div>
                      </form>
                    )}

                    {/* Subtasks List */}
                    {totalSubtasks === 0 ? (
                      <div className="rounded-md border border-dashed border-[#E2E6EE] py-5 text-center text-xs text-[#737987]">
                        No subtasks yet. Break down work into smaller trackable steps.
                      </div>
                    ) : (
                      (() => {
                        const filteredSubtasks = task.subtasks.filter((sub) => {
                          if (
                            subStatusFilter !== "ALL" &&
                            sub.status !== subStatusFilter
                          ) {
                            return false;
                          }
                          const subAssigneeId =
                            sub.assigneeId ?? sub.assignee?.id ?? null;
                          if (
                            subAssigneeFilter === "UNASSIGNED" &&
                            subAssigneeId !== null
                          ) {
                            return false;
                          }
                          if (
                            subAssigneeFilter !== "ALL" &&
                            subAssigneeFilter !== "UNASSIGNED" &&
                            subAssigneeId !== subAssigneeFilter
                          ) {
                            return false;
                          }
                          return true;
                        });

                        if (filteredSubtasks.length === 0) {
                          return (
                            <div className="rounded-md border border-dashed border-[#E2E6EE] py-5 text-center text-xs text-[#737987]">
                              No subtasks match the selected filter.
                            </div>
                          );
                        }

                        return (
                      <>
                        <input
                          ref={subFileInputRef}
                          type="file"
                          multiple
                          onChange={handleSubtaskFileUpload}
                          className="hidden"
                        />
                        <div className="divide-y divide-[#EAECF0] overflow-hidden rounded-lg border border-[#EAECF0] bg-white">
                          {filteredSubtasks.map((sub) => {
                            const isDone = sub.status === "DONE";
                            const overdue = isTaskOverdue(sub.dueDate, sub.status);
                            const subAssigneeId =
                              sub.assigneeId ?? sub.assignee?.id ?? null;
                            const isSubtaskSupervisor =
                              currentUserRole === "ADMIN" ||
                              currentUserRole === "MANAGER" ||
                              isProjectManager ||
                              task.assigneeId === currentUserId;
                            const canControlThisSub =
                              isSubtaskSupervisor ||
                              canMarkComplete ||
                              subAssigneeId === currentUserId ||
                              (subAssigneeId === null && canUpdateStatus);
                            const canDeleteThisSub =
                              (isSubtaskSupervisor ||
                                subAssigneeId === currentUserId ||
                                (subAssigneeId === null && canUpdateStatus)) &&
                              (!isDone ||
                                currentUserRole === "ADMIN" ||
                                currentUserRole === "MANAGER" ||
                                isProjectManager);
                            const subLinks = sub.links || [];
                            const subAttachments = sub.attachments || [];
                            const isSubLinkFormOpen = subLinkTargetId === sub.id;
                            return (
                              <div
                                key={sub.id}
                                className={cn(
                                  "group transition-colors",
                                  draggingSubtaskId === sub.id &&
                                    "bg-[#FBF2EC]/60 ring-2 ring-inset ring-[#B55E27]/60 dark:bg-[#E29763]/10 dark:ring-[#E29763]/60"
                                )}
                                onDragOver={(e) => {
                                  if (
                                    !canControlThisSub ||
                                    !e.dataTransfer?.types?.includes("Files")
                                  ) {
                                    return;
                                  }
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.dataTransfer.dropEffect = "copy";
                                  if (draggingSubtaskId !== sub.id) {
                                    setDraggingSubtaskId(sub.id);
                                  }
                                }}
                                onDragLeave={(e) => {
                                  if (
                                    !e.currentTarget.contains(
                                      e.relatedTarget as Node | null
                                    )
                                  ) {
                                    setDraggingSubtaskId((prev) =>
                                      prev === sub.id ? null : prev
                                    );
                                  }
                                }}
                                onDrop={(e) => {
                                  if (!canControlThisSub) return;
                                  if (!e.dataTransfer?.files?.length) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setDraggingSubtaskId(null);
                                  void uploadFilesToSubtask(
                                    sub.id,
                                    e.dataTransfer.files
                                  );
                                }}
                              >
                                <div className="flex items-start gap-2.5 px-3 py-2.5 hover:bg-[#F7F8FA] transition-colors">
                                  <button
                                    type="button"
                                    disabled={!canControlThisSub}
                                    onClick={() =>
                                      handleSubtaskStatusToggle(sub.id, sub.status)
                                    }
                                    className="mt-0.5 shrink-0 text-[#737987] hover:text-[#B55E27] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:text-[#737987]"
                                    title={
                                      !canControlThisSub
                                        ? sub.assignee
                                          ? `Assigned to ${sub.assignee.name}`
                                          : "View only"
                                        : isDone
                                        ? "Reopen as To Do"
                                        : sub.status === "TODO"
                                        ? "Start subtask (In Progress)"
                                        : "Mark as Done"
                                    }
                                  >
                                    {isDone ? (
                                      <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                                    ) : (
                                      <Circle className="h-4 w-4" />
                                    )}
                                  </button>

                                  <div className="min-w-0 flex-1">
                                    <button
                                      type="button"
                                      onClick={() => loadTask(sub.id)}
                                      className={cn(
                                        "text-left text-[13px] font-medium hover:text-[#B55E27] truncate block w-full",
                                        isDone
                                          ? "line-through text-[#9CA3AF]"
                                          : "text-[#20232B]"
                                      )}
                                    >
                                      <span className="font-mono text-[11px] text-[#9CA3AF] mr-1.5">
                                        {sub.taskKey}
                                      </span>
                                      {sub.title}
                                    </button>

                                    {(subLinks.length > 0 ||
                                      subAttachments.length > 0) && (
                                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                        {subLinks.map((lnk) => {
                                          const kind = getTaskLinkKind(lnk.url);
                                          const canDeleteThisLink =
                                            canControlThisSub ||
                                            lnk.addedById === currentUserId;
                                          return (
                                            <span
                                              key={lnk.id}
                                              className={cn(
                                                "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium max-w-full",
                                                kind === "spreadsheet"
                                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                                                  : "border-[#E2E6EE] bg-[#F7F8FA] text-[#525866] dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#CBD5E1]"
                                              )}
                                            >
                                              {kind === "spreadsheet" ? (
                                                <FileSpreadsheet className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                              ) : (
                                                <Link2 className="h-3 w-3 shrink-0 text-[#B55E27] dark:text-[#E29763]" />
                                              )}
                                              <a
                                                href={lnk.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                title={lnk.url}
                                                className="truncate max-w-[160px] hover:underline"
                                              >
                                                {lnk.title}
                                              </a>
                                              {canDeleteThisLink && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleDeleteSubtaskLink(
                                                      sub.id,
                                                      lnk.id
                                                    )
                                                  }
                                                  className="ml-0.5 rounded p-0.5 opacity-60 hover:opacity-100 hover:text-red-600"
                                                  title="Remove link"
                                                >
                                                  <X className="h-2.5 w-2.5" />
                                                </button>
                                              )}
                                            </span>
                                          );
                                        })}
                                        {subAttachments.map((att) => (
                                          <button
                                            key={att.id}
                                            type="button"
                                            onClick={() =>
                                              openAttachmentPreview({
                                                id: att.id,
                                                fileName: att.fileName,
                                                fileUrl: att.fileUrl,
                                                mimeType: att.mimeType,
                                                fileSize: att.fileSize,
                                              })
                                            }
                                            title={`Preview ${att.fileName}`}
                                            className="inline-flex items-center gap-1 rounded-md border border-[#E2E6EE] bg-[#F7F8FA] px-1.5 py-0.5 text-[10.5px] font-medium text-[#525866] hover:border-[#B55E27]/40 hover:text-[#B55E27] dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#CBD5E1] dark:hover:border-[#E29763]/45 dark:hover:text-[#F0B489] max-w-full"
                                          >
                                            <Paperclip className="h-3 w-3 shrink-0" />
                                            <span className="truncate max-w-[140px]">
                                              {att.fileName}
                                            </span>
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {canControlThisSub && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (isSubLinkFormOpen) {
                                              setSubLinkTargetId(null);
                                              setSubLinkUrl("");
                                              setSubLinkTitle("");
                                            } else {
                                              setSubLinkTargetId(sub.id);
                                              setSubLinkUrl("");
                                              setSubLinkTitle("");
                                            }
                                          }}
                                          className={cn(
                                            "rounded p-1 transition-colors",
                                            isSubLinkFormOpen
                                              ? "bg-[#FBF2EC] text-[#B55E27]"
                                              : "text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#B55E27]"
                                          )}
                                          title="Add spreadsheet or work link"
                                        >
                                          <Link2 className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={uploadingSubFileId === sub.id}
                                          onClick={() => {
                                            subFileTargetIdRef.current = sub.id;
                                            subFileInputRef.current?.click();
                                          }}
                                          className="rounded p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#20232B] transition-colors disabled:opacity-50"
                                          title="Attach file to subtask"
                                        >
                                          {uploadingSubFileId === sub.id ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B55E27]" />
                                          ) : (
                                            <Paperclip className="h-3.5 w-3.5" />
                                          )}
                                        </button>
                                      </>
                                    )}
                                    {canUpdateStatus && (
                                      <button
                                        type="button"
                                        disabled={duplicatingSubtaskId === sub.id}
                                        onClick={() =>
                                          handleDuplicateSubtask(sub.id)
                                        }
                                        className="rounded p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#20232B] transition-colors disabled:opacity-50"
                                        title="Duplicate subtask"
                                      >
                                        {duplicatingSubtaskId === sub.id ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B55E27]" />
                                        ) : (
                                          <Copy className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    )}
                                    <PriorityBadge
                                      priority={sub.priority}
                                      showLabel={false}
                                    />
                                    <Select
                                      value={sub.status}
                                      disabled={!canControlThisSub}
                                      onValueChange={(v) =>
                                        handleSubtaskStatusChange(
                                          sub.id,
                                          v as TaskStatus
                                        )
                                      }
                                    >
                                      <SelectTrigger className="h-6 w-[108px] text-[11px] px-2">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="TODO">To Do</SelectItem>
                                        <SelectItem value="IN_PROGRESS">
                                          In Progress
                                        </SelectItem>
                                        <SelectItem value="IN_REVIEW">
                                          In Review
                                        </SelectItem>
                                        <SelectItem value="DONE">Done</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    {sub.dueDate && (
                                      <span
                                        className={cn(
                                          "text-[11px] hidden sm:inline",
                                          overdue
                                            ? "text-[#EF4444] font-medium"
                                            : "text-[#737987]"
                                        )}
                                      >
                                        {formatCompactDate(sub.dueDate)}
                                      </span>
                                    )}
                                    {canControlThisSub ? (
                                      <Select
                                        value={subAssigneeId || "__unassigned__"}
                                        disabled={updatingSubAssigneeId === sub.id}
                                        onValueChange={(v) =>
                                          handleSubtaskAssigneeChange(
                                            sub.id,
                                            v === "__unassigned__" ? null : v
                                          )
                                        }
                                      >
                                        <SelectTrigger
                                          className="h-6 w-auto min-w-[34px] max-w-[116px] gap-1 px-1.5 text-[11px] border-transparent hover:border-[#EAECF0] bg-transparent"
                                          title={
                                            sub.assignee
                                              ? `Assigned to ${sub.assignee.name} — click to change`
                                              : "Unassigned — click to assign"
                                          }
                                        >
                                          {updatingSubAssigneeId === sub.id ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B55E27]" />
                                          ) : sub.assignee ? (
                                            <UserAvatar
                                              name={sub.assignee.name}
                                              avatarUrl={sub.assignee.avatarUrl}
                                              size="xs"
                                            />
                                          ) : (
                                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-dashed border-[#CBD5E1] text-[10px] text-[#9CA3AF]">
                                              ?
                                            </span>
                                          )}
                                        </SelectTrigger>
                                        <SelectContent align="end">
                                          <SelectItem value="__unassigned__">
                                            Unassigned
                                          </SelectItem>
                                          {users
                                            .filter((u) => {
                                              if (
                                                task.project.memberIds &&
                                                task.project.memberIds.length > 0
                                              ) {
                                                return task.project.memberIds.includes(
                                                  u.id
                                                );
                                              }
                                              return true;
                                            })
                                            .map((u) => (
                                              <SelectItem
                                                key={u.id}
                                                value={u.id}
                                              >
                                                {u.name}
                                              </SelectItem>
                                            ))}
                                        </SelectContent>
                                      </Select>
                                    ) : (
                                      sub.assignee && (
                                        <UserAvatar
                                          name={sub.assignee.name}
                                          avatarUrl={sub.assignee.avatarUrl}
                                          size="xs"
                                        />
                                      )
                                    )}
                                    {canDeleteThisSub && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPendingDeleteSubtask({
                                            id: sub.id,
                                            taskKey: sub.taskKey,
                                            title: sub.title,
                                            status: sub.status,
                                          })
                                        }
                                        className="opacity-0 group-hover:opacity-100 rounded p-1 text-[#9CA3AF] hover:text-red-600 transition-opacity"
                                        title="Remove subtask"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isSubLinkFormOpen && (
                                  <form
                                    onSubmit={(e) =>
                                      handleAddSubtaskLink(e, sub.id)
                                    }
                                    className="border-t border-[#EAECF0] bg-[#FBF2EC]/30 px-3 py-2.5 space-y-2 dark:border-white/[0.08] dark:bg-[#E29763]/[0.07]"
                                  >
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <Input
                                        type="url"
                                        value={subLinkUrl}
                                        onChange={(e) =>
                                          setSubLinkUrl(e.target.value)
                                        }
                                        placeholder="Paste Google Sheet, Excel, or link URL..."
                                        className="h-8 text-xs"
                                        autoFocus
                                        required
                                      />
                                      <Input
                                        type="text"
                                        value={subLinkTitle}
                                        maxLength={200}
                                        onChange={(e) =>
                                          setSubLinkTitle(e.target.value)
                                        }
                                        placeholder="Title (optional, e.g. Q4 Sheet)"
                                        className="h-8 text-xs"
                                      />
                                    </div>
                                    <div className="flex items-center justify-end gap-1.5">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 text-xs"
                                        onClick={() => {
                                          setSubLinkTargetId(null);
                                          setSubLinkUrl("");
                                          setSubLinkTitle("");
                                        }}
                                      >
                                        Cancel
                                      </Button>
                                      <Button
                                        type="submit"
                                        size="sm"
                                        className="h-7 text-xs"
                                        disabled={
                                          addingSubLink || !subLinkUrl.trim()
                                        }
                                      >
                                        {addingSubLink && (
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                        )}
                                        Add Link
                                      </Button>
                                    </div>
                                  </form>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                        );
                      })()
                    )}
                  </div>
                )}

                {/* Links & Attachments Section */}
                <div
                  className={cn(
                    "space-y-2.5 rounded-xl transition-all",
                    isDraggingAttachment &&
                      "ring-2 ring-dashed ring-[#B55E27] bg-[#FBF2EC]/50 p-2.5 -mx-2.5 dark:ring-[#E29763] dark:bg-[#E29763]/[0.08]"
                  )}
                  onDragEnter={(e) => {
                    if (
                      !canAttachToCurrentTask ||
                      !e.dataTransfer?.types?.includes("Files")
                    ) {
                      return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    attachmentDragDepthRef.current += 1;
                    setIsDraggingAttachment(true);
                  }}
                  onDragOver={(e) => {
                    if (
                      !canAttachToCurrentTask ||
                      !e.dataTransfer?.types?.includes("Files")
                    ) {
                      return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = "copy";
                  }}
                  onDragLeave={(e) => {
                    if (!canAttachToCurrentTask) return;
                    e.preventDefault();
                    e.stopPropagation();
                    attachmentDragDepthRef.current = Math.max(
                      0,
                      attachmentDragDepthRef.current - 1
                    );
                    if (attachmentDragDepthRef.current === 0) {
                      setIsDraggingAttachment(false);
                    }
                  }}
                  onDrop={(e) => {
                    if (!canAttachToCurrentTask) return;
                    e.preventDefault();
                    e.stopPropagation();
                    attachmentDragDepthRef.current = 0;
                    setIsDraggingAttachment(false);
                    if (e.dataTransfer?.files?.length) {
                      void uploadFilesToTask(e.dataTransfer.files);
                    }
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#737987]">
                        Links &amp; Attachments
                      </h3>
                      <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                        {(task.links?.length ?? 0) + task.attachments.length}
                      </span>
                    </div>
                    {canAttachToCurrentTask && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => setShowAddLinkForm((v) => !v)}
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          Add Link
                        </Button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={uploadingFile}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          {uploadingFile ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          Upload File
                        </Button>
                      </div>
                    )}
                  </div>

                  {isDraggingAttachment && canAttachToCurrentTask && (
                    <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#B55E27] bg-[#FBF2EC]/80 py-3 text-xs font-medium text-[#9E4F1E] dark:border-[#E29763] dark:bg-[#E29763]/15 dark:text-[#F0B489]">
                      <Upload className="h-4 w-4" />
                      Drop files here to upload (max 10 MB each)
                    </div>
                  )}

                  {showAddLinkForm && canAttachToCurrentTask && (
                    <form
                      onSubmit={handleAddLink}
                      className="rounded-lg border border-[#B55E27]/30 bg-[#FBF2EC]/30 p-3 space-y-2.5 dark:border-[#E29763]/25 dark:bg-[#E29763]/[0.07]"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Input
                          type="url"
                          value={linkUrl}
                          onChange={(e) => setLinkUrl(e.target.value)}
                          placeholder="Paste Google Sheet, Excel, or link URL..."
                          className="h-8 text-xs"
                          autoFocus
                          required
                        />
                        <Input
                          type="text"
                          value={linkTitle}
                          maxLength={200}
                          onChange={(e) => setLinkTitle(e.target.value)}
                          placeholder="Title (optional, e.g. Sprint Tracker)"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => {
                            setShowAddLinkForm(false);
                            setLinkUrl("");
                            setLinkTitle("");
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={addingLink || !linkUrl.trim()}
                        >
                          {addingLink && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          Save Link
                        </Button>
                      </div>
                    </form>
                  )}

                  {(task.links?.length ?? 0) === 0 &&
                  task.attachments.length === 0 ? (
                    <button
                      type="button"
                      disabled={!canAttachToCurrentTask || uploadingFile}
                      onClick={() =>
                        canAttachToCurrentTask && fileInputRef.current?.click()
                      }
                      className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#E2E6EE] py-5 text-center text-xs text-[#737987] transition-colors hover:border-[#B55E27]/50 hover:bg-[#FBF2EC]/30 disabled:cursor-default disabled:hover:border-[#E2E6EE] disabled:hover:bg-transparent dark:border-white/[0.1] dark:hover:border-[#E29763]/45 dark:hover:bg-[#E29763]/[0.05]"
                    >
                      <Upload className="h-4 w-4 text-[#9CA3AF]" />
                      <span>
                        Drag &amp; drop files here, click to upload (max 10MB),
                        or add a spreadsheet link.
                      </span>
                    </button>
                  ) : (
                    <div className="divide-y divide-[#EAECF0] overflow-hidden rounded-lg border border-[#EAECF0] bg-white">
                      {(task.links || []).map((lnk) => {
                        const kind = getTaskLinkKind(lnk.url);
                        const canDeleteThisLink =
                          canDeleteAttachment || lnk.addedBy.id === currentUserId;
                        return (
                          <div
                            key={lnk.id}
                            className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-[#F7F8FA]/80 transition-colors"
                          >
                            <a
                              href={lnk.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left group"
                            >
                              <div
                                className={cn(
                                  "flex h-9 w-9 shrink-0 items-center justify-center rounded border",
                                  kind === "spreadsheet"
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400"
                                    : kind === "document"
                                    ? "border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400"
                                    : "border-[#EAECF0] bg-[#F7F8FA] text-[#B55E27] dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#E29763]"
                                )}
                              >
                                {kind === "spreadsheet" ? (
                                  <FileSpreadsheet className="h-4 w-4" />
                                ) : kind === "document" ? (
                                  <FileText className="h-4 w-4" />
                                ) : (
                                  <Link2 className="h-4 w-4" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <p className="truncate text-xs font-medium text-[#20232B] group-hover:text-[#B55E27] transition-colors">
                                    {lnk.title}
                                  </p>
                                  {kind === "spreadsheet" && (
                                    <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700 border border-emerald-200 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                                      Sheet
                                    </span>
                                  )}
                                </div>
                                <p className="truncate text-[11px] text-[#9CA3AF]">
                                  {lnk.url} · Added by {lnk.addedBy.name} ·{" "}
                                  {formatRelativeTime(lnk.createdAt)}
                                </p>
                              </div>
                            </a>
                            <div className="flex items-center gap-1 shrink-0">
                              <a
                                href={lnk.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#737987] hover:bg-[#FBF2EC] hover:text-[#B55E27]"
                                title="Open link"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(lnk.url);
                                    toast.success("Link copied to clipboard");
                                  } catch {
                                    toast.error("Could not copy link");
                                  }
                                }}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#737987] hover:bg-[#F3F4F6] hover:text-[#20232B]"
                                title="Copy link"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              {canDeleteThisLink && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLink(lnk.id)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#737987] hover:bg-red-50 hover:text-red-600"
                                  title="Remove link"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {task.attachments.map((att) => {
                        const isImage =
                          (att.mimeType || "").toLowerCase().startsWith("image/") &&
                          !(att.mimeType || "").toLowerCase().includes("svg");
                        const canDeleteThisAttachment =
                          canDeleteAttachment || att.uploadedBy.id === currentUserId;
                        return (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-[#F7F8FA]/80 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => openAttachmentPreview(att)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left group"
                            >
                              {isImage ? (
                                <img
                                  src={`${att.fileUrl}?preview=1`}
                                  alt={att.fileName}
                                  className="h-9 w-9 shrink-0 rounded border border-[#EAECF0] object-cover bg-[#F7F8FA]"
                                />
                              ) : (
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#EAECF0] bg-[#F7F8FA] text-[#737987]">
                                  <Paperclip className="h-4 w-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-[#20232B] group-hover:text-[#B55E27] transition-colors">
                                  {att.fileName}
                                </p>
                                <p className="text-[11px] text-[#9CA3AF]">
                                  {formatFileSize(att.fileSize)} · Uploaded by{" "}
                                  {att.uploadedBy.name} ·{" "}
                                  {formatRelativeTime(att.createdAt)}
                                </p>
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openAttachmentPreview(att)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#737987] hover:bg-[#FBF2EC] hover:text-[#B55E27]"
                                title="Preview"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <a
                                href={att.fileUrl}
                                download
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#737987] hover:bg-[#F3F4F6] hover:text-[#20232B]"
                                title="Download"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                              {canDeleteThisAttachment && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAttachment(att.id)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#737987] hover:bg-red-50 hover:text-red-600"
                                  title="Delete file"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
              )}

              {/* COMMENTS SUBSECTION (Pinned Agile Composer + Scrollable Thread) */}
              {activeSection === "comments" && (
                <div className="flex flex-1 flex-col min-h-0 overflow-hidden">
                  {/* Scrollable Comments Thread */}
                  <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-4 space-y-3">
                    {task.comments.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-14 text-center">
                        <MessageSquare className="h-7 w-7 text-[#CBD5E1] mb-2" />
                        <p className="text-sm font-medium text-[#20232B]">
                          No comments yet
                        </p>
                        <p className="mt-1 text-xs text-[#737987] max-w-xs">
                          Drop a quick standup update, QA note, or @mention a
                          teammate below.
                        </p>
                      </div>
                    ) : (
                      (() => {
                        const rootComments = task.comments.filter(
                          (c) => !c.parentId
                        );
                        const repliesByParent = new Map<
                          string,
                          typeof task.comments
                        >();
                        for (const c of task.comments) {
                          if (c.parentId) {
                            const arr = repliesByParent.get(c.parentId) || [];
                            arr.push(c);
                            repliesByParent.set(c.parentId, arr);
                          }
                        }

                        const renderCommentCard = (
                          c: (typeof task.comments)[number],
                          isReply = false
                        ) => {
                          const isAuthor = c.author.id === currentUserId;
                          const canDelete =
                            isAuthor || currentUserRole === "ADMIN";
                          const isEditing = editingCommentId === c.id;

                          return (
                            <div
                              key={c.id}
                              className={cn(
                                "flex gap-2.5 min-w-0",
                                isReply &&
                                  "ml-8 pl-3 border-l-2 border-[#F2D8C4] dark:border-[#E29763]/30"
                              )}
                            >
                              <UserAvatar
                                name={c.author.name}
                                avatarUrl={c.author.avatarUrl}
                                size={isReply ? "xs" : "sm"}
                                className="mt-0.5 shrink-0"
                              />
                              <div className="flex-1 min-w-0 overflow-hidden rounded-lg border border-[#EAECF0] bg-[#F7F8FA]/80 px-3.5 py-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="truncate text-xs font-semibold text-[#20232B]">
                                      {c.author.name}
                                    </span>
                                    {c.editedAt && (
                                      <span className="text-[10px] text-[#9CA3AF]">
                                        (edited)
                                      </span>
                                    )}
                                  </div>
                                  <span className="shrink-0 text-[11px] text-[#9CA3AF]">
                                    {formatRelativeTime(c.createdAt)}
                                  </span>
                                </div>

                                {isEditing ? (
                                  <div className="mt-2 space-y-2">
                                    <Textarea
                                      rows={2}
                                      value={editingCommentText}
                                      onChange={(e) =>
                                        setEditingCommentText(e.target.value)
                                      }
                                      className="bg-white text-xs"
                                      autoFocus
                                    />
                                    <div className="flex items-center justify-end gap-1.5">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-6 px-2 text-[11px]"
                                        onClick={() => {
                                          setEditingCommentId(null);
                                          setEditingCommentText("");
                                        }}
                                      >
                                        Cancel
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled={
                                          savingCommentEdit ||
                                          !editingCommentText.trim()
                                        }
                                        className="h-6 px-2.5 text-[11px]"
                                        onClick={() =>
                                          handleSaveCommentEdit(c.id)
                                        }
                                      >
                                        {savingCommentEdit && (
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                        )}
                                        Save
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <RichCommentContent content={c.content} />
                                    <CommentReactionsBar
                                      reactions={c.reactions}
                                      currentUserId={currentUserId}
                                      onToggleReaction={(emoji) =>
                                        handleToggleCommentReaction(c.id, emoji)
                                      }
                                    />
                                    <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#737987]">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReplyingTo({
                                            id: c.parentId || c.id,
                                            authorName: c.author.name,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 hover:text-[#B55E27] transition-colors"
                                      >
                                        <CornerDownRight className="h-3 w-3" />
                                        Reply
                                      </button>
                                      {isAuthor && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingCommentId(c.id);
                                            setEditingCommentText(c.content);
                                          }}
                                          className="inline-flex items-center gap-1 hover:text-[#20232B] transition-colors"
                                        >
                                          <Pencil className="h-3 w-3" />
                                          Edit
                                        </button>
                                      )}
                                      {canDelete && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDeleteComment(c.id)
                                          }
                                          className="inline-flex items-center gap-1 hover:text-red-600 transition-colors"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                          Delete
                                        </button>
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        };

                        return rootComments.map((root) => {
                          const replies = repliesByParent.get(root.id) || [];
                          return (
                            <div key={root.id} className="space-y-2">
                              {renderCommentCard(root, false)}
                              {replies.map((reply) =>
                                renderCommentCard(reply, true)
                              )}
                            </div>
                          );
                        });
                      })()
                    )}
                  </div>

                  {/* Sticky Agile Comment Composer */}
                  <div className="border-t border-[#EAECF0] bg-white px-6 py-3.5 shrink-0 space-y-2.5">
                    {replyingTo && (
                      <div className="flex items-center justify-between gap-2 rounded-md border border-[#F2D8C4] bg-[#FBF2EC] px-2.5 py-1.5 text-xs text-[#9E4F1E]">
                        <span className="inline-flex items-center gap-1.5">
                          <CornerDownRight className="h-3.5 w-3.5" />
                          Replying to <strong>{replyingTo.authorName}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setReplyingTo(null)}
                          className="rounded p-0.5 hover:bg-[#F2D8C4]/60 dark:hover:bg-[#E29763]/20"
                          aria-label="Cancel reply"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    {/* 1-Click Agile Quick Updates */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        "Started working on this",
                        "Ready for QA review",
                        "Found a bug — needs fix",
                        "Blocked — need help",
                      ].map((snippet) => (
                        <button
                          key={snippet}
                          type="button"
                          onClick={() =>
                            setCommentText((prev) =>
                              prev ? `${prev} ${snippet}` : snippet
                            )
                          }
                          className="rounded-full border border-[#E2E6EE] bg-[#F7F8FA] px-2.5 py-0.5 text-[11px] font-medium text-[#525866] hover:border-[#B55E27]/50 hover:bg-[#FBF2EC] hover:text-[#9E4F1E] transition-colors"
                        >
                          + {snippet}
                        </button>
                      ))}
                    </div>

                    <form onSubmit={handleAddComment} className="space-y-2">
                      {pendingCommentMedia && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F2D8C4] bg-[#FBF2EC]/70 dark:border-[#E29763]/30 dark:bg-[#2A1E17]/70 px-2.5 py-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={pendingCommentMedia.url}
                              alt={pendingCommentMedia.label}
                              className={cn(
                                "h-10 w-14 rounded-lg shrink-0",
                                pendingCommentMedia.type === "gif"
                                  ? "object-cover border border-[#EAECF0] dark:border-white/10"
                                  : "object-contain bg-white/60 dark:bg-black/25 p-0.5"
                              )}
                            />
                            <div className="min-w-0">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9E4F1E] dark:text-[#E29763]">
                                {pendingCommentMedia.type === "gif"
                                  ? "GIF Attached"
                                  : "Sticker Attached"}
                              </p>
                              <p className="truncate text-xs font-medium text-[#20232B] dark:text-[#F1F3F7]">
                                {pendingCommentMedia.label}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPendingCommentMedia(null)}
                            className="rounded-full p-1 text-[#737987] hover:bg-black/5 hover:text-[#20232B] dark:hover:bg-white/10 dark:hover:text-white"
                            aria-label="Remove attached GIF or sticker"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                      <div className="relative">
                        <Textarea
                          rows={2}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              (e.metaKey || e.ctrlKey) &&
                              e.key === "Enter" &&
                              (commentText.trim() || pendingCommentMedia) &&
                              !postingComment
                            ) {
                              e.preventDefault();
                              handleAddComment(e);
                            }
                          }}
                          placeholder="Write an update or @mention a colleague... (Ctrl+Enter to post)"
                        />
                        {showMentionList && (
                          <div className="absolute bottom-full left-0 mb-1 z-20 w-56 rounded-md border border-[#EAECF0] bg-white p-1 shadow-lg max-h-40 overflow-y-auto">
                            {users.map((u) => (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => insertMention(u.name)}
                                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-[#F7F8FA]"
                              >
                                <UserAvatar
                                  name={u.name}
                                  avatarUrl={u.avatarUrl}
                                  size="xs"
                                />
                                <span className="truncate font-medium">
                                  {u.name}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        {showCommentLinkBox && (
                          <div className="dm-card absolute bottom-full left-0 right-0 mb-1.5 z-20 rounded-xl border border-[#EAECF0] bg-white p-3 shadow-xl space-y-2.5 dark:border-white/[0.1] dark:bg-[#13151A]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#737987]">
                                <Link2 className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
                                Mention Link in Comment
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowCommentLinkBox(false)}
                                className="rounded p-0.5 text-[#737987] hover:bg-[#F3F4F6] hover:text-[#20232B] dark:hover:bg-white/[0.06]"
                                aria-label="Close link inserter"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {mentionableTaskLinks.length > 0 && (
                              <div className="space-y-1">
                                <p className="text-[10.5px] font-medium text-[#737987]">
                                  Attached on this ticket
                                </p>
                                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                                  {mentionableTaskLinks.map((lnk) => {
                                    const isSheet =
                                      getTaskLinkKind(lnk.url) ===
                                      "spreadsheet";
                                    return (
                                      <button
                                        key={lnk.id}
                                        type="button"
                                        onClick={() =>
                                          insertCommentLink(lnk.url, lnk.title)
                                        }
                                        className={cn(
                                          "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors max-w-full",
                                          isSheet
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                                            : "border-[#E2E6EE] bg-[#F7F8FA] text-[#525866] hover:border-[#B55E27]/40 hover:text-[#B55E27] dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-[#CBD5E1]"
                                        )}
                                      >
                                        {isSheet ? (
                                          <FileSpreadsheet className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                        ) : (
                                          <Link2 className="h-3 w-3 shrink-0" />
                                        )}
                                        <span className="truncate max-w-[160px]">
                                          {lnk.title}
                                        </span>
                                        {lnk.source && (
                                          <span className="font-mono text-[9.5px] opacity-70">
                                            ({lnk.source})
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <Input
                                type="url"
                                value={commentLinkUrl}
                                onChange={(e) =>
                                  setCommentLinkUrl(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    if (commentLinkUrl.trim()) {
                                      insertCommentLink(
                                        commentLinkUrl,
                                        commentLinkLabel
                                      );
                                    }
                                  }
                                }}
                                placeholder="Paste URL (Google Sheet, Doc, etc.)"
                                className="h-8 text-xs"
                                autoFocus
                              />
                              <Input
                                type="text"
                                value={commentLinkLabel}
                                maxLength={120}
                                onChange={(e) =>
                                  setCommentLinkLabel(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    if (commentLinkUrl.trim()) {
                                      insertCommentLink(
                                        commentLinkUrl,
                                        commentLinkLabel
                                      );
                                    }
                                  }
                                }}
                                placeholder="Label (optional, e.g. Tracker Sheet)"
                                className="h-8 text-xs"
                              />
                            </div>
                            <div className="flex justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => setShowCommentLinkBox(false)}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 text-xs"
                                disabled={!commentLinkUrl.trim()}
                                onClick={() =>
                                  insertCommentLink(
                                    commentLinkUrl,
                                    commentLinkLabel
                                  )
                                }
                              >
                                Insert Link
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => {
                              setShowCommentLinkBox(false);
                              setShowMentionList((v) => !v);
                            }}
                          >
                            <AtSign className="h-3.5 w-3.5" />
                            Mention
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => {
                              setShowMentionList(false);
                              setShowCommentLinkBox((v) => !v);
                            }}
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            Link
                          </Button>
                          <CommentPopCulturePicker
                            onInsertEmoji={(emoji) =>
                              setCommentText((prev) => `${prev}${emoji}`)
                            }
                            onInsertGif={(gif) =>
                              setPendingCommentMedia({
                                type: "gif",
                                url: gif.url,
                                label: gif.label,
                              })
                            }
                            onInsertSticker={(sticker) =>
                              setPendingCommentMedia({
                                type: "sticker",
                                url: sticker.url,
                                label: sticker.label,
                              })
                            }
                          />
                        </div>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={
                            postingComment ||
                            (!commentText.trim() && !pendingCommentMedia)
                          }
                        >
                          {postingComment ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          Post Comment
                        </Button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Blocked Ticket Save Confirmation Warning Dialog */}
      <Dialog
        open={!!blockedSaveWarning}
        onOpenChange={(o) => {
          if (!o) setBlockedSaveWarning(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-amber-800">
              Task Has Unfinished Blockers
            </DialogTitle>
            <DialogDescription>
              <strong className="text-[#20232B]">{task?.taskKey}</strong> is
              still blocked by unfinished prerequisite task(s). Are you sure you
              want to change its status anyway?
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-amber-200 bg-amber-50/80 p-3 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Blocking Tasks
            </p>
            {blockedSaveWarning?.map((b) => (
              <div
                key={b.taskKey}
                className="flex items-center gap-2 text-xs text-amber-950"
              >
                <span className="font-mono font-semibold shrink-0">
                  {b.taskKey}
                </span>
                <span className="truncate">{b.title}</span>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBlockedSaveWarning(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={async () => {
                setBlockedSaveWarning(null);
                await handleSaveChanges(true);
              }}
            >
              Confirm &amp; Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Attachment Preview Modal */}
      <Dialog
        open={!!previewAttachment}
        onOpenChange={(open) => !open && setPreviewAttachment(null)}
      >
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="truncate pr-8">
              {previewAttachment?.fileName}
            </DialogTitle>
            <DialogDescription>
              {previewAttachment
                ? `${formatFileSize(previewAttachment.fileSize)}${
                    previewAttachment.uploadedBy?.name
                      ? ` · Uploaded by ${previewAttachment.uploadedBy.name}`
                      : ""
                  }`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {previewAttachment && (
            <div className="flex-1 min-h-[260px] overflow-auto rounded-lg border border-[#EAECF0] bg-[#F7F8FA] flex items-center justify-center p-3">
              {(previewAttachment.mimeType || "")
                .toLowerCase()
                .startsWith("image/") &&
              !(previewAttachment.mimeType || "")
                .toLowerCase()
                .includes("svg") ? (
                <img
                  src={`${previewAttachment.fileUrl}?preview=1`}
                  alt={previewAttachment.fileName}
                  className="max-h-[68vh] max-w-full rounded object-contain shadow-subtle"
                />
              ) : (previewAttachment.mimeType || "").toLowerCase() ===
                "application/pdf" ? (
                <iframe
                  src={`${previewAttachment.fileUrl}?preview=1`}
                  title={previewAttachment.fileName}
                  className="h-[68vh] w-full rounded bg-white"
                />
              ) : (previewAttachment.mimeType || "")
                  .toLowerCase()
                  .startsWith("video/") ? (
                <video
                  src={`${previewAttachment.fileUrl}?preview=1`}
                  controls
                  className="max-h-[68vh] max-w-full rounded"
                />
              ) : (previewAttachment.mimeType || "")
                  .toLowerCase()
                  .startsWith("audio/") ? (
                <audio
                  src={`${previewAttachment.fileUrl}?preview=1`}
                  controls
                  className="w-full max-w-md"
                />
              ) : loadingPreviewText ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#B55E27]" />
              ) : previewTextContent !== null ? (
                <pre className="w-full max-h-[65vh] overflow-auto rounded bg-white p-4 text-xs font-mono text-[#20232B] whitespace-pre-wrap">
                  {previewTextContent}
                </pre>
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                  <FileText className="h-10 w-10 text-[#9CA3AF]" />
                  <p className="text-sm font-medium text-[#20232B]">
                    Inline preview not available for this file type
                  </p>
                  <p className="text-xs text-[#737987]">
                    Download the file to open it on your device.
                  </p>
                </div>
              )}
            </div>
          )}

          {previewAttachment && (
            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="outline" asChild>
                <a
                  href={`${previewAttachment.fileUrl}?preview=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open in New Tab
                </a>
              </Button>
              <Button asChild>
                <a href={previewAttachment.fileUrl} download>
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm Subtask Deletion Dialog (warns on In Progress / Done subtasks) */}
      <Dialog
        open={Boolean(pendingDeleteSubtask)}
        onOpenChange={(o) => {
          if (!o) setPendingDeleteSubtask(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Subtask</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <strong className="text-[#20232B]">
                {pendingDeleteSubtask?.taskKey}: {pendingDeleteSubtask?.title}
              </strong>
              ?
            </DialogDescription>
          </DialogHeader>
          {pendingDeleteSubtask &&
            (pendingDeleteSubtask.status === "IN_PROGRESS" ||
              pendingDeleteSubtask.status === "IN_REVIEW" ||
              pendingDeleteSubtask.status === "DONE") && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {pendingDeleteSubtask.status === "DONE"
                  ? "This subtask is already completed. Deleting it will recalculate the parent ticket's progress."
                  : "This subtask is currently active/in progress. Deleting it will permanently remove its work record."}
              </div>
            )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={deletingSubtask}
              onClick={() => setPendingDeleteSubtask(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deletingSubtask}
              onClick={handleConfirmDeleteSubtask}
            >
              {deletingSubtask && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Delete Subtask
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete task {task?.taskKey}?</DialogTitle>
            <DialogDescription>
              This permanently removes the task along with all subtasks,
              comments, links, and attachments.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteTask}
              disabled={deleting}
            >
              {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Delete Task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
