"use client";

import { useMemo, useState } from "react";
import { Building2, Check, Plus, Search, UserPlus, X } from "@/components/icons";
import type { UserSummary } from "@/types";
import { cn } from "@/lib/utils";
import { matchesPhoneticQuery } from "@/lib/search/phonetic";
import { UserAvatar } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface CollaboratorPickerProps {
  /** Users eligible to be added (should already be scoped to project members, excluding assignee). */
  candidates: UserSummary[];
  /** Fallback lookup map for already-selected users (e.g. if a user was removed from project later). */
  allUsers?: UserSummary[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
}

export function CollaboratorPicker({
  candidates,
  allUsers,
  selectedIds,
  onChange,
  disabled = false,
  placeholder = "Add collaborator",
}: CollaboratorPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");

  const userLookup = useMemo(() => {
    const map = new Map<string, UserSummary>();
    for (const u of allUsers || []) map.set(u.id, u);
    for (const u of candidates) map.set(u.id, u);
    return map;
  }, [allUsers, candidates]);

  const selectedUsers = useMemo(
    () =>
      selectedIds
        .map((id) => userLookup.get(id))
        .filter((u): u is UserSummary => Boolean(u)),
    [selectedIds, userLookup]
  );

  const departmentGroups = useMemo(() => {
    const map = new Map<string, { id: string; name: string; userIds: string[] }>();
    for (const u of candidates) {
      if (u.department?.id && u.department?.name) {
        const existing = map.get(u.department.id);
        if (existing) {
          existing.userIds.push(u.id);
        } else {
          map.set(u.department.id, {
            id: u.department.id,
            name: u.department.name,
            userIds: [u.id],
          });
        }
      }
    }
    return Array.from(map.values());
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const q = search.trim();
    return candidates.filter((u) => {
      if (deptFilter !== "ALL" && u.department?.id !== deptFilter) {
        return false;
      }
      if (q) {
        return matchesPhoneticQuery(q, [
          u.name,
          u.email,
          u.designation,
          u.department?.name,
        ]);
      }
      return true;
    });
  }, [candidates, search, deptFilter]);

  const toggleOne = (id: string) => {
    if (disabled) return;
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const toggleDepartment = (deptUserIds: string[]) => {
    if (disabled) return;
    const allSelected =
      deptUserIds.length > 0 &&
      deptUserIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      onChange(selectedIds.filter((id) => !deptUserIds.includes(id)));
    } else {
      onChange(Array.from(new Set([...selectedIds, ...deptUserIds])));
    }
  };

  return (
    <div className="flex-1 min-w-0">
      <div className="flex flex-wrap items-center gap-1.5">
        {selectedUsers.map((u) => (
          <span
            key={u.id}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#B55E27]/40 bg-[#FBF2EC] pl-1.5 pr-1.5 py-0.5 text-[11px] font-medium text-[#9E4F1E]"
          >
            <UserAvatar name={u.name} avatarUrl={u.avatarUrl} size="xs" />
            <span className="max-w-[140px] truncate">{u.name}</span>
            {!disabled && (
              <button
                type="button"
                onClick={() => toggleOne(u.id)}
                className="ml-0.5 rounded-sm p-0.5 text-[#B55E27] hover:bg-[#B55E27]/15 hover:text-[#3B33A8] transition-colors"
                aria-label={`Remove ${u.name}`}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}

        {disabled && selectedUsers.length === 0 && (
          <span className="text-xs text-[#9CA3AF]">None</span>
        )}

        {!disabled && (
          <Popover
            open={open}
            onOpenChange={(next) => {
              setOpen(next);
              if (!next) {
                setSearch("");
                setDeptFilter("ALL");
              }
            }}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-6 items-center gap-1 rounded-md border border-dashed border-[#C7CBE0] bg-white px-2 text-[11px] font-medium text-[#525866] hover:border-[#B55E27] hover:bg-[#FBF2EC] hover:text-[#9E4F1E] transition-colors"
              >
                <UserPlus className="h-3 w-3" />
                {selectedUsers.length > 0 ? "Add" : placeholder}
              </button>
            </PopoverTrigger>

            <PopoverContent
              align="start"
              className="w-[300px] p-0 overflow-hidden"
            >
              {/* Search Header */}
              <div className="border-b border-[#EAECF0] p-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search project members..."
                    autoFocus
                    className="h-8 w-full rounded-full border border-[#E2E6EE] bg-[#F7F8FA] pl-8 pr-7 text-xs text-[#20232B] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:bg-white focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#525866]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Department Quick-Select & Filter (scoped to project members only) */}
                {departmentGroups.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDeptFilter("ALL")}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                        deptFilter === "ALL"
                          ? "bg-[#20232B] text-white"
                          : "bg-[#F3F4F6] text-[#525866] hover:bg-[#EAECF0]"
                      )}
                    >
                      All ({candidates.length})
                    </button>
                    {departmentGroups.map((dept) => {
                      const allInDept =
                        dept.userIds.length > 0 &&
                        dept.userIds.every((id) => selectedIds.includes(id));
                      return (
                        <button
                          key={dept.id}
                          type="button"
                          onClick={() => toggleDepartment(dept.userIds)}
                          title={
                            allInDept
                              ? `Remove all ${dept.name} members`
                              : `Add all ${dept.name} members in this project`
                          }
                          className={cn(
                            "inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                            allInDept
                              ? "border-[#B55E27] bg-[#B55E27] text-white"
                              : "border-[#E2E6EE] bg-white text-[#525866] hover:border-[#B55E27] hover:text-[#9E4F1E]"
                          )}
                        >
                          {allInDept ? (
                            <Check className="h-2.5 w-2.5" />
                          ) : (
                            <Plus className="h-2.5 w-2.5" />
                          )}
                          <Building2 className="h-2.5 w-2.5 opacity-70" />
                          {dept.name} ({dept.userIds.length})
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Scrollable Project Members Checklist */}
              <div className="max-h-[220px] overflow-y-auto p-1">
                {candidates.length === 0 ? (
                  <div className="px-3 py-5 text-center text-xs text-[#737987]">
                    No other members in this project. Add members to the project
                    first.
                  </div>
                ) : filteredCandidates.length === 0 ? (
                  <div className="px-3 py-5 text-center text-xs text-[#737987]">
                    No matching project members found.
                  </div>
                ) : (
                  filteredCandidates.map((u) => {
                    const active = selectedIds.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => toggleOne(u.id)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                          active
                            ? "bg-[#FBF2EC] text-[#9E4F1E]"
                            : "text-[#20232B] hover:bg-[#F7F8FA]"
                        )}
                      >
                        <UserAvatar
                          name={u.name}
                          avatarUrl={u.avatarUrl}
                          size="xs"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium leading-tight">
                            {u.name}
                          </p>
                          {(u.designation || u.department?.name) && (
                            <p className="truncate text-[10.5px] text-[#737987]">
                              {[u.designation, u.department?.name]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </div>
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                            active
                              ? "border-[#B55E27] bg-[#B55E27] text-white"
                              : "border-[#D1D5DB] bg-white"
                          )}
                        >
                          {active && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Footer Actions */}
              {candidates.length > 0 && (
                <div className="flex items-center justify-between border-t border-[#EAECF0] bg-[#F7F8FA] px-2.5 py-1.5 text-[11px]">
                  <span className="text-[#737987]">
                    {selectedIds.length} of {candidates.length} selected
                  </span>
                  <div className="flex items-center gap-2">
                    {selectedIds.length < candidates.length && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange(
                            Array.from(
                              new Set([
                                ...selectedIds,
                                ...filteredCandidates.map((u) => u.id),
                              ])
                            )
                          )
                        }
                        className="font-medium text-[#B55E27] hover:text-[#9E4F1E]"
                      >
                        Select shown
                      </button>
                    )}
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onChange([])}
                        className="text-[#737987] hover:text-[#20232B]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              )}
            </PopoverContent>
          </Popover>
        )}

        {!disabled && selectedUsers.length > 1 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] text-[#737987] hover:text-[#20232B] px-1"
          >
            Clear all
          </button>
        )}
      </div>
    </div>
  );
}
