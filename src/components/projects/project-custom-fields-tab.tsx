"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckSquare,
  Hash,
  Link2,
  ListFilter,
  Loader2,
  Plus,
  SlidersHorizontal,
  Trash2,
  Type,
} from "lucide-react";
import { toast } from "sonner";
import type { ProjectCustomFieldItem } from "@/types";
import {
  createProjectCustomFieldAction,
  deleteProjectCustomFieldAction,
} from "@/actions/custom-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const FIELD_TYPE_META: Record<
  ProjectCustomFieldItem["fieldType"],
  { label: string; icon: typeof Type }
> = {
  TEXT: { label: "Text", icon: Type },
  NUMBER: { label: "Number", icon: Hash },
  DATE: { label: "Date", icon: Calendar },
  SELECT: { label: "Dropdown", icon: ListFilter },
  CHECKBOX: { label: "Checkbox", icon: CheckSquare },
  URL: { label: "URL Link", icon: Link2 },
};

export function ProjectCustomFieldsTab({
  projectId,
  initialFields,
  canManage,
}: {
  projectId: string;
  initialFields: ProjectCustomFieldItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [fields, setFields] = useState<ProjectCustomFieldItem[]>(initialFields);
  const [name, setName] = useState("");
  const [fieldType, setFieldType] =
    useState<ProjectCustomFieldItem["fieldType"]>("TEXT");
  const [optionsText, setOptionsText] = useState("");
  const [required, setRequired] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const options =
      fieldType === "SELECT"
        ? optionsText
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean)
        : [];

    setSubmitting(true);
    const res = await createProjectCustomFieldAction({
      projectId,
      name: name.trim(),
      fieldType,
      options,
      required,
    });
    setSubmitting(false);

    if (res.error) {
      toast.error(res.error);
      return;
    }

    if (res.field) {
      setFields((prev) => [...prev, res.field as ProjectCustomFieldItem]);
    }
    setName("");
    setFieldType("TEXT");
    setOptionsText("");
    setRequired(false);
    toast.success("Custom field added to project tasks");
    router.refresh();
  };

  const handleDelete = async (field: ProjectCustomFieldItem) => {
    setDeletingId(field.id);
    const res = await deleteProjectCustomFieldAction(field.id);
    setDeletingId(null);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setFields((prev) => prev.filter((f) => f.id !== field.id));
    toast.success(`Removed custom field "${field.name}"`);
    router.refresh();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {canManage && (
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 rounded-lg border border-[#EAECF0] bg-white p-4 shadow-subtle space-y-3.5"
        >
          <div>
            <h3 className="text-[14px] font-semibold text-[#20232B]">
              Add Custom Task Field
            </h3>
            <p className="text-xs text-[#737987] mt-0.5">
              Define project-specific fields that appear on every task in this
              project.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cf-name" className="text-xs">
              Field Name
            </Label>
            <Input
              id="cf-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Environment, Story Points, Client URL"
              maxLength={80}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Field Type</Label>
            <Select
              value={fieldType}
              onValueChange={(v) =>
                setFieldType(v as ProjectCustomFieldItem["fieldType"])
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TEXT">Text</SelectItem>
                <SelectItem value="NUMBER">Number</SelectItem>
                <SelectItem value="DATE">Date</SelectItem>
                <SelectItem value="SELECT">Dropdown (Select)</SelectItem>
                <SelectItem value="CHECKBOX">Checkbox (Yes/No)</SelectItem>
                <SelectItem value="URL">URL Link</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {fieldType === "SELECT" && (
            <div className="space-y-1.5">
              <Label htmlFor="cf-options" className="text-xs">
                Dropdown Options (comma-separated)
              </Label>
              <Input
                id="cf-options"
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                placeholder="e.g., Staging, Production, QA"
                className="h-8 text-xs"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-[#525866] cursor-pointer">
            <input
              type="checkbox"
              checked={required}
              onChange={(e) => setRequired(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#635BDB]"
            />
            <span>Mark as required when saving custom fields</span>
          </label>

          <Button
            type="submit"
            size="sm"
            disabled={submitting || !name.trim()}
            className="w-full"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add Field
          </Button>
        </form>
      )}

      <div
        className={
          canManage
            ? "lg:col-span-7 rounded-lg border border-[#EAECF0] bg-white p-4 shadow-subtle"
            : "lg:col-span-12 rounded-lg border border-[#EAECF0] bg-white p-4 shadow-subtle"
        }
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-[14px] font-semibold text-[#20232B]">
              Project Custom Fields ({fields.length})
            </h3>
            <p className="text-xs text-[#737987]">
              These fields appear inside the Details panel of every ticket in
              this project.
            </p>
          </div>
        </div>

        {fields.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#D9DEE7] py-10 text-center">
            <SlidersHorizontal className="mx-auto h-6 w-6 text-[#9CA3AF] mb-2" />
            <p className="text-sm font-medium text-[#20232B]">
              No custom fields yet
            </p>
            <p className="mt-1 text-xs text-[#737987]">
              {canManage
                ? "Add a custom field on the left to capture project-specific metadata on tasks."
                : "Project managers can configure custom task fields for this project."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EAECF0] rounded-lg border border-[#EAECF0]">
            {fields.map((field) => {
              const meta = FIELD_TYPE_META[field.fieldType];
              const Icon = meta.icon;
              return (
                <div
                  key={field.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#F0EFFF] text-[#635BDB]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-[#20232B]">
                          {field.name}
                        </span>
                        <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-medium text-[#525866]">
                          {meta.label}
                        </span>
                        {field.required && (
                          <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-600">
                            Required
                          </span>
                        )}
                      </div>
                      {field.fieldType === "SELECT" &&
                        field.options.length > 0 && (
                          <p className="truncate text-[11px] text-[#737987] mt-0.5">
                            Options: {field.options.join(", ")}
                          </p>
                        )}
                    </div>
                  </div>

                  {canManage && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={deletingId === field.id}
                      onClick={() => handleDelete(field)}
                      className="h-7 w-7 text-[#9CA3AF] hover:text-red-600 hover:bg-red-50 shrink-0"
                      title="Delete custom field"
                    >
                      {deletingId === field.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
