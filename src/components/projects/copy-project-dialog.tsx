"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2 } from "@/components/icons";
import { toast } from "sonner";
import { duplicateProjectAction } from "@/actions/projects";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PROJECT_COLORS = [
  "#B55E27",
  "#2563EB",
  "#16A34A",
  "#9333EA",
  "#DC2626",
  "#0891B2",
  "#D97706",
  "#4F46E5",
  "#DB2777",
  "#0F766E",
];

function suggestProjectCode(name: string): string {
  const cleaned = name
    .trim()
    .replace(/\.(com|net|org|io|co|ai|app)$/i, "")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "COPY";
  if (words.length === 1) {
    return words[0]!.slice(0, 8).toUpperCase();
  }
  const initials = words
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  if (initials.length >= 2 && initials.length <= 8) return initials;
  return words
    .join("")
    .slice(0, 8)
    .toUpperCase();
}

export function CopyProjectDialog({
  open,
  onOpenChange,
  sourceProject,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceProject: {
    id: string;
    name: string;
    code: string;
    color: string;
  } | null;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [color, setColor] = useState("#B55E27");
  const [copyTasks, setCopyTasks] = useState(true);
  const [copyAssignees, setCopyAssignees] = useState(true);
  const [copyMembers, setCopyMembers] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && sourceProject) {
      const nextName = `${sourceProject.name} (Copy)`;
      setName(nextName);
      setCode(`${sourceProject.code.slice(0, 9)}2`);
      setCodeManuallyEdited(false);
      setColor(sourceProject.color || "#B55E27");
      setCopyTasks(true);
      setCopyAssignees(true);
      setCopyMembers(true);
    }
  }, [open, sourceProject]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceProject || submitting) return;
    setSubmitting(true);
    const res = await duplicateProjectAction({
      sourceProjectId: sourceProject.id,
      name,
      code,
      color,
      copyTasks,
      copyAssignees,
      copyMembers,
    });
    setSubmitting(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    const taskNote =
      res.copiedTasksCount && res.copiedTasksCount > 0
        ? ` with ${res.copiedTasksCount} task${res.copiedTasksCount === 1 ? "" : "s"}`
        : "";
    toast.success(`Project "${name.trim()}" created${taskNote}`);
    onOpenChange(false);
    router.refresh();
    if (res.projectId) {
      router.push(`/projects/${res.projectId}`);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!submitting) onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
            Copy Project
          </DialogTitle>
          <DialogDescription>
            {sourceProject
              ? `Create a new project from "${sourceProject.name}" with a fresh name, code, and reset task checklist.`
              : ""}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="copy-project-name">New Project Name</Label>
            <Input
              id="copy-project-name"
              value={name}
              maxLength={120}
              required
              autoFocus
              placeholder="e.g. newsite.com"
              onChange={(e) => {
                const next = e.target.value;
                setName(next);
                if (!codeManuallyEdited) {
                  setCode(suggestProjectCode(next));
                }
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="copy-project-code">Project Code</Label>
            <Input
              id="copy-project-code"
              value={code}
              maxLength={12}
              required
              placeholder="e.g. NEWSITE"
              className="font-mono uppercase"
              onChange={(e) => {
                setCodeManuallyEdited(true);
                setCode(
                  e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                );
              }}
            />
            <p className="text-[11px] text-[#737987]">
              Used as the ticket prefix (e.g. {code || "CODE"}-1,{" "}
              {code || "CODE"}-2).
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Project Color</Label>
            <div className="flex flex-wrap gap-2">
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                  className={`h-6 w-6 rounded-full transition-transform ${
                    color === c
                      ? "scale-110 ring-2 ring-[#20232B] ring-offset-2 dark:ring-white dark:ring-offset-[#14161D]"
                      : "hover:scale-105"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 text-xs dark:border-white/[0.08] dark:bg-white/[0.03]">
            <label className="flex items-center gap-2 font-medium text-[#20232B] dark:text-[#F4F6FA] cursor-pointer">
              <input
                type="checkbox"
                checked={copyTasks}
                onChange={(e) => setCopyTasks(e.target.checked)}
                className="rounded border-[#D5D9E2]"
              />
              Copy all tasks &amp; subtasks (reset to To Do)
            </label>
            <label
              className={`flex items-center gap-2 pl-5 cursor-pointer ${
                copyTasks
                  ? "text-[#525866] dark:text-[#B4BAC6]"
                  : "text-[#9CA3AF] opacity-60 cursor-not-allowed"
              }`}
            >
              <input
                type="checkbox"
                disabled={!copyTasks}
                checked={copyTasks && copyAssignees}
                onChange={(e) => setCopyAssignees(e.target.checked)}
                className="rounded border-[#D5D9E2]"
              />
              Keep existing task assignees
            </label>
            <label className="flex items-center gap-2 font-medium text-[#20232B] dark:text-[#F4F6FA] cursor-pointer">
              <input
                type="checkbox"
                checked={copyMembers}
                onChange={(e) => setCopyMembers(e.target.checked)}
                className="rounded border-[#D5D9E2]"
              />
              Copy team members
            </label>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || name.trim().length < 2 || code.length < 2}
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy Project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
