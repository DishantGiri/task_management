import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  addDays,
  format,
  formatDistance,
  isSameDay,
  startOfDay,
} from "date-fns";
import { getServerNow, getServerTodayStr } from "@/lib/utils/server-clock";

export { getServerNow, getServerTodayStr };

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function formatShortDate(date: Date | string | null | undefined): string {
  if (!date) return "No date";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return format(d, "MMM d, yyyy");
}

export function formatCompactDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  const serverNow = getServerNow();
  if (isSameDay(d, serverNow)) return "Today";
  if (isSameDay(d, addDays(serverNow, 1))) return "Tomorrow";
  return format(d, "MMM d");
}

export function formatRelativeTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return formatDistance(d, getServerNow(), { addSuffix: true });
}

export function isTaskOverdue(
  dueDate: Date | string | null | undefined,
  status: string
): boolean {
  if (!dueDate || status === "DONE") return false;
  const d = typeof dueDate === "string" ? new Date(dueDate) : dueDate;
  return startOfDay(d) < startOfDay(getServerNow());
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function getStatusProgressScore(status: string): number {
  switch (status) {
    case "DONE":
      return 100;
    case "IN_REVIEW":
      return 75;
    case "IN_PROGRESS":
      return 40;
    default:
      return 0;
  }
}

export function getDisplayTaskProgress(task: {
  status: string;
  progress?: number | null;
  subtasks?: Array<{ status: string; progress?: number | null }>;
}): number {
  // When a parent ticket has subtasks, progress is strictly (DONE subtasks / total subtasks) * 100.
  // Only DONE subtasks count; 100% progress does NOT auto-close the parent ticket.
  if (task.subtasks && task.subtasks.length > 0) {
    const doneCount = task.subtasks.filter((s) => s.status === "DONE").length;
    return Math.round((doneCount / task.subtasks.length) * 100);
  }

  if (task.status === "DONE") return 100;

  if (Array.isArray(task.subtasks)) {
    return getStatusProgressScore(task.status);
  }

  return Math.min(
    Math.max(task.progress ?? 0, getStatusProgressScore(task.status)),
    100
  );
}

const QA_PATTERN = /\b(qa|q\.a\.|tester|testing|quality\s*assurance|quality)\b/i;

export function isQaOrTester(
  designation?: string | null,
  departmentName?: string | null
): boolean {
  return (
    (Boolean(designation) && QA_PATTERN.test(designation!)) ||
    (Boolean(departmentName) && QA_PATTERN.test(departmentName!))
  );
}

export function canUserMarkTaskComplete(user: {
  role: string;
  designation?: string | null;
  departmentName?: string | null;
}): boolean {
  if (user.role === "ADMIN" || user.role === "MANAGER") return true;
  return isQaOrTester(user.designation, user.departmentName);
}

export function validateTaskStatusTransition(params: {
  currentStatus: string;
  nextStatus: string;
  isSubtask: boolean;
  totalSubtasks: number;
  incompleteSubtasks: number;
  canMarkComplete: boolean;
  hasAssignee?: boolean;
  incompleteBlockers?: string[];
}): string | null {
  const {
    currentStatus,
    nextStatus,
    isSubtask,
    totalSubtasks,
    incompleteSubtasks,
    canMarkComplete,
    hasAssignee = true,
    incompleteBlockers = [],
  } = params;

  if (currentStatus === nextStatus) return null;

  // 0. Cannot move a parent ticket out of To Do while it is unassigned
  if (
    !isSubtask &&
    hasAssignee === false &&
    currentStatus === "TODO" &&
    nextStatus !== "TODO"
  ) {
    return "Please assign this task before changing its status.";
  }

  // 0b. Modern Agile dependency gate: cannot hand off to In Review / QA or Done while blocked
  if (
    incompleteBlockers.length > 0 &&
    (nextStatus === "IN_REVIEW" || nextStatus === "DONE")
  ) {
    return `Blocked by ${incompleteBlockers.join(", ")}. Complete blocking tasks before moving to ${
      nextStatus === "IN_REVIEW" ? "In Review / QA" : "Done"
    }.`;
  }

  // 1. Cannot jump directly from To Do to Done without starting work first
  if (currentStatus === "TODO" && nextStatus === "DONE") {
    return isSubtask
      ? "Start this subtask (move to In Progress) before marking it Done."
      : "Start this task (move to In Progress) before marking it Done.";
  }

  // 2. Main task must be started (In Progress) before moving to In Review / QA
  if (!isSubtask && currentStatus === "TODO" && nextStatus === "IN_REVIEW") {
    return "Start this task (move to In Progress) before moving it to In Review / QA.";
  }

  // 3. Main task cannot skip In Review / QA straight from In Progress to Done
  if (!isSubtask && currentStatus === "IN_PROGRESS" && nextStatus === "DONE") {
    return "Move this task to In Review / QA for verification before marking it Done.";
  }

  // 4. Main task cannot move to In Review / QA or Done while subtasks remain incomplete
  if (
    !isSubtask &&
    totalSubtasks > 0 &&
    incompleteSubtasks > 0 &&
    (nextStatus === "IN_REVIEW" || nextStatus === "DONE")
  ) {
    return `Complete all subtasks (${
      totalSubtasks - incompleteSubtasks
    }/${totalSubtasks} done) before moving this task to ${
      nextStatus === "IN_REVIEW" ? "In Review / QA" : "Done"
    }.`;
  }

  // 5. Only QA/Tester, Project Manager, or Admin can mark a main task Done
  if (!isSubtask && nextStatus === "DONE" && !canMarkComplete) {
    return "Only QA / Testers, Project Managers, or Admins can mark a task complete. Move it to In Review / QA for verification.";
  }

  // 6. Only QA/Tester, Project Manager, or Admin can kick a parent task back from In Review / QA
  if (
    !isSubtask &&
    currentStatus === "IN_REVIEW" &&
    (nextStatus === "IN_PROGRESS" || nextStatus === "TODO") &&
    !canMarkComplete
  ) {
    return "Only QA / Testers, Project Managers, or Admins can return a task from In Review / QA to In Progress.";
  }

  // 7. Only QA/Tester, Project Manager, or Admin can reopen a completed parent ticket
  if (!isSubtask && currentStatus === "DONE" && nextStatus !== "DONE" && !canMarkComplete) {
    return "Only Project Managers, Admins, or QA can reopen a completed parent ticket.";
  }

  return null;
}

export const STATUS_CONFIG = {
  TODO: {
    label: "To Do",
    color: "#64748B",
    bg: "bg-slate-100 text-slate-700 border-slate-200/80",
    dot: "bg-slate-400",
  },
  IN_PROGRESS: {
    label: "In Progress",
    color: "#3B82F6",
    bg: "bg-blue-50 text-blue-700 border-blue-200/80",
    dot: "bg-blue-500",
  },
  IN_REVIEW: {
    label: "In Review / QA",
    color: "#F59E0B",
    bg: "bg-amber-50 text-amber-700 border-amber-200/80",
    dot: "bg-amber-500",
  },
  DONE: {
    label: "Done",
    color: "#16A34A",
    bg: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    dot: "bg-emerald-500",
  },
} as const;

export const PRIORITY_CONFIG = {
  LOW: {
    label: "Low",
    color: "#64748B",
    bg: "bg-slate-50 text-slate-600 border-slate-200",
  },
  MEDIUM: {
    label: "Medium",
    color: "#3B82F6",
    bg: "bg-blue-50 text-blue-700 border-blue-200",
  },
  HIGH: {
    label: "High",
    color: "#F59E0B",
    bg: "bg-amber-50 text-amber-700 border-amber-200",
  },
  URGENT: {
    label: "Urgent",
    color: "#EF4444",
    bg: "bg-red-50 text-red-700 border-red-200",
  },
  MAYDAY: {
    label: "Mayday",
    color: "#B91C1C",
    bg: "bg-red-600 text-white border-red-700 font-semibold",
  },
} as const;

export const PROJECT_STATUS_CONFIG = {
  PLANNING: {
    label: "Planning",
    bg: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400",
  },
  ACTIVE: {
    label: "Active",
    bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
  ON_HOLD: {
    label: "On Hold",
    bg: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
  },
  COMPLETED: {
    label: "Completed",
    bg: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dot: "bg-indigo-500",
  },
  ARCHIVED: {
    label: "Archived",
    bg: "bg-zinc-100 text-zinc-600 border-zinc-200",
    dot: "bg-zinc-400",
  },
} as const;

export const ROLE_CONFIG = {
  ADMIN: {
    label: "Admin",
    bg: "bg-[#FBF2EC] text-[#9E4F1E] border-[#D9D6FE]",
  },
  MANAGER: {
    label: "Manager",
    bg: "bg-blue-50 text-blue-700 border-blue-200",
  },
  EMPLOYEE: {
    label: "Employee",
    bg: "bg-slate-100 text-slate-700 border-slate-200",
  },
} as const;
