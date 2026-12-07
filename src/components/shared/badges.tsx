import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
} from "@/components/icons";
import {
  cn,
  PRIORITY_CONFIG,
  PROJECT_STATUS_CONFIG,
  ROLE_CONFIG,
  STATUS_CONFIG,
} from "@/lib/utils";
import type { Priority, ProjectStatus, Role, TaskStatus } from "@prisma/client";

export function TaskStatusBadge({
  status,
  compact = false,
}: {
  status: TaskStatus;
  compact?: boolean;
}) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.TODO;
  const Icon =
    status === "DONE"
      ? CheckCircle2
      : status === "IN_REVIEW"
      ? Eye
      : status === "IN_PROGRESS"
      ? Clock
      : Circle;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        compact ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-[11px]",
        cfg.bg
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {cfg.label}
    </span>
  );
}

export function PriorityBadge({
  priority,
  showLabel = true,
}: {
  priority: Priority;
  showLabel?: boolean;
}) {
  const cfg = PRIORITY_CONFIG[priority] ?? PRIORITY_CONFIG.MEDIUM;
  const Icon =
    priority === "MAYDAY" || priority === "URGENT"
      ? AlertCircle
      : priority === "HIGH"
      ? ArrowUp
      : priority === "MEDIUM"
      ? ArrowRight
      : ArrowDown;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        cfg.bg
      )}
      title={
        priority === "MAYDAY"
          ? "Mayday — Must be resolved today (blocks HRMS clock-out)"
          : `Priority: ${cfg.label}`
      }
    >
      <Icon
        className={cn(
          "h-3 w-3 shrink-0",
          priority === "MAYDAY" && "animate-pulse"
        )}
      />
      {showLabel ? cfg.label : null}
    </span>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const cfg = PROJECT_STATUS_CONFIG[status] ?? PROJECT_STATUS_CONFIG.ACTIVE;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        cfg.bg
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dot)} />
      {cfg.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  const cfg = ROLE_CONFIG[role];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        cfg.bg
      )}
    >
      {cfg.label}
    </span>
  );
}
