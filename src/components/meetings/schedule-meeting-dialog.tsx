"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  Lock,
  Search,
  ShieldCheck,
  Users,
  Video,
  X,
} from "@/components/icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  MeetingCapabilities,
  MeetingSummaryDTO,
} from "@/lib/meetings/types";

const TIMEZONES = [
  "UTC",
  "Asia/Kathmandu",
  "Asia/Kolkata",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function ScheduleMeetingDialog({
  open,
  onOpenChange,
  projects = [],
  users = [],
  defaultProjectId = null,
  defaultTaskId = null,
  defaultTitle = "",
  capabilities,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects?: { id: string; code: string; name: string }[];
  users?: {
    id: string;
    name: string;
    email: string;
    designation?: string | null;
    departmentName?: string | null;
  }[];
  defaultProjectId?: string | null;
  defaultTaskId?: string | null;
  defaultTitle?: string;
  capabilities?: MeetingCapabilities | null;
  onCreated?: (meeting: MeetingSummaryDTO) => void;
}) {
  const router = useRouter();
  const browserTz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      : "UTC";

  const defaultStart = () => {
    const d = new Date(Date.now() + 15 * 60_000);
    d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
      d.getDate()
    )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const [title, setTitle] = useState(defaultTitle);
  const [description, setDescription] = useState("");
  const [startsAtLocal, setStartsAtLocal] = useState(defaultStart);
  const [durationMin, setDurationMin] = useState(45);
  const [timezone, setTimezone] = useState(
    TIMEZONES.includes(browserTz) ? browserTz : "UTC"
  );
  const [recurrence, setRecurrence] = useState<
    "NONE" | "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY"
  >("NONE");
  const [remindMinutes, setRemindMinutes] = useState(10);
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? "");
  const [accessPolicy, setAccessPolicy] = useState<
    "WORKSPACE_ONLY" | "INVITED_ONLY" | "GUEST_ALLOWED"
  >("WORKSPACE_ONLY");
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(true);
  const [encryptionMode, setEncryptionMode] = useState<"STANDARD_DTLS" | "E2EE">(
    "STANDARD_DTLS"
  );
  const [allowChat, setAllowChat] = useState(true);
  const [allowScreenShare, setAllowScreenShare] = useState(true);
  const [allowGuestHistory, setAllowGuestHistory] = useState(false);
  const [autoRecord, setAutoRecord] = useState(false);
  const [autoTranscribe, setAutoTranscribe] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [inviteSearch, setInviteSearch] = useState("");
  const [inviteFilter, setInviteFilter] = useState<string>("ALL");
  const [guestEmailsRaw, setGuestEmailsRaw] = useState("");
  const [saving, setSaving] = useState(false);

  const isE2ee = encryptionMode === "E2EE";

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const u of users) {
      if (u.departmentName) set.add(u.departmentName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = inviteSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (inviteFilter === "SELECTED" && !selectedUserIds.includes(u.id)) {
        return false;
      }
      if (inviteFilter === "UNSELECTED" && selectedUserIds.includes(u.id)) {
        return false;
      }
      if (
        inviteFilter !== "ALL" &&
        inviteFilter !== "SELECTED" &&
        inviteFilter !== "UNSELECTED" &&
        (u.departmentName ?? "") !== inviteFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.departmentName ?? "").toLowerCase().includes(q) ||
        (u.designation ?? "").toLowerCase().includes(q)
      );
    });
  }, [users, inviteSearch, inviteFilter, selectedUserIds]);

  const allFilteredSelected =
    filteredUsers.length > 0 &&
    filteredUsers.every((u) => selectedUserIds.includes(u.id));

  const toggleSelectAllFiltered = () => {
    if (filteredUsers.length === 0) return;
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredUsers.map((u) => u.id));
      setSelectedUserIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedUserIds((prev) => {
        const next = new Set(prev);
        for (const u of filteredUsers) next.add(u.id);
        return Array.from(next);
      });
    }
  };

  const toggleUser = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (startNow: boolean) => {
    const cleanTitle = title.trim() || "Quick Taskquay Meeting";
    setSaving(true);
    try {
      const inviteEmails = guestEmailsRaw
        .split(/[\s,;]+/)
        .map((e) => e.trim())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

      const startsIso = startsAtLocal
        ? new Date(startsAtLocal).toISOString()
        : new Date().toISOString();

      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cleanTitle,
          description: description.trim() || undefined,
          startNow,
          startsAt: startsIso,
          durationMin,
          timezone,
          recurrence,
          remindMinutes,
          projectId: projectId || defaultProjectId || null,
          taskId: defaultTaskId || null,
          accessPolicy,
          waitingRoomEnabled,
          encryptionMode,
          allowChat,
          allowScreenShare,
          allowGuestHistory,
          autoRecord: isE2ee ? false : autoRecord,
          autoTranscribe: isE2ee ? false : autoTranscribe,
          allowAiNotes: !isE2ee,
          inviteUserIds: selectedUserIds,
          inviteEmails,
        }),
      });
      const json = (await res.json()) as {
        data?: MeetingSummaryDTO;
        error?: string;
      };
      if (!res.ok || !json.data) {
        toast.error(json.error || "Could not create meeting");
        return;
      }

      toast.success(
        startNow ? "Meeting room created" : `Scheduled "${json.data.title}"`
      );
      onCreated?.(json.data);
      onOpenChange(false);
      if (startNow) {
        router.push(`/meet/${json.data.code}`);
      }
    } catch {
      toast.error("Network error while creating meeting");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-[24px] border-[#E2E6EE] bg-white p-6 dark:border-white/[0.08] dark:bg-[#13151B]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-[#181B22] dark:text-[#F4F6FA]">
            <CalendarClock className="h-5 w-5 text-[#B55E27] dark:text-[#E29763]" />
            Schedule a Taskquay Meeting
          </DialogTitle>
          <DialogDescription className="text-xs text-[#6B7280] dark:text-[#9AA1AD]">
            Configure access policy, waiting room, recurrence, host permissions, and project context.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                Meeting title
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sprint 14 Architecture Sync"
                className="rounded-xl"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                Start date & time
              </label>
              <input
                type="datetime-local"
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#DCE1EA] bg-white px-3 text-sm text-[#181B22] dark:border-white/[0.10] dark:bg-[#1A1D25] dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                  Duration
                </label>
                <select
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-[#DCE1EA] bg-white px-2.5 text-sm text-[#181B22] dark:border-white/[0.10] dark:bg-[#1A1D25] dark:text-white"
                >
                  <option value={15}>15 min</option>
                  <option value={30}>30 min</option>
                  <option value={45}>45 min</option>
                  <option value={60}>60 min</option>
                  <option value={90}>90 min</option>
                  <option value={120}>2 hours</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                  Recurrence
                </label>
                <select
                  value={recurrence}
                  onChange={(e) =>
                    setRecurrence(
                      e.target.value as
                        | "NONE"
                        | "DAILY"
                        | "WEEKLY"
                        | "BIWEEKLY"
                        | "MONTHLY"
                    )
                  }
                  className="h-10 w-full rounded-xl border border-[#DCE1EA] bg-white px-2.5 text-sm text-[#181B22] dark:border-white/[0.10] dark:bg-[#1A1D25] dark:text-white"
                >
                  <option value="NONE">One-time</option>
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                  <option value="BIWEEKLY">Bi-weekly</option>
                  <option value="MONTHLY">Monthly</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                Time zone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#DCE1EA] bg-white px-2.5 text-sm text-[#181B22] dark:border-white/[0.10] dark:bg-[#1A1D25] dark:text-white"
              >
                {Array.from(new Set([browserTz, ...TIMEZONES])).map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                Reminder
              </label>
              <select
                value={remindMinutes}
                onChange={(e) => setRemindMinutes(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#DCE1EA] bg-white px-2.5 text-sm text-[#181B22] dark:border-white/[0.10] dark:bg-[#1A1D25] dark:text-white"
              >
                <option value={0}>No reminder</option>
                <option value={5}>5 min before</option>
                <option value={10}>10 min before</option>
                <option value={15}>15 min before</option>
                <option value={30}>30 min before</option>
                <option value={60}>1 hour before</option>
              </select>
            </div>

            {projects.length > 0 && !defaultTaskId && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                  Link to project (optional)
                </label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DCE1EA] bg-white px-2.5 text-sm text-[#181B22] dark:border-white/[0.10] dark:bg-[#1A1D25] dark:text-white"
                >
                  <option value="">Workspace-wide meeting</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.code}] {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                Agenda / notes (optional)
              </label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Topics, links, or goals for this meeting..."
                className="rounded-xl"
              />
            </div>
          </div>

          {/* Access Policy & Security */}
          <div className="rounded-2xl border border-[#E5E9F0] bg-[#F8FAFC] p-3.5 dark:border-white/[0.07] dark:bg-white/[0.025]">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#525866] dark:text-[#A0A7B4]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
              Access & Host Controls
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {(
                [
                  {
                    value: "WORKSPACE_ONLY",
                    label: "Workspace only",
                    hint: "Signed-in members",
                  },
                  {
                    value: "INVITED_ONLY",
                    label: "Invited only",
                    hint: "Strict invite list",
                  },
                  {
                    value: "GUEST_ALLOWED",
                    label: "Guests allowed",
                    hint: "External links + lobby",
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setAccessPolicy(opt.value)}
                  className={cn(
                    "rounded-xl border p-2.5 text-left transition-all",
                    accessPolicy === opt.value
                      ? "border-[#B55E27] bg-[#FBF2EC] dark:border-[#E29763] dark:bg-[#E29763]/15"
                      : "border-[#E2E6EE] bg-white hover:bg-[#F3F5F8] dark:border-white/[0.08] dark:bg-white/[0.02]"
                  )}
                >
                  <p className="text-xs font-semibold text-[#181B22] dark:text-white">
                    {opt.label}
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-[#9AA1AD]">
                    {opt.hint}
                  </p>
                </button>
              ))}
            </div>

            <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
              <label className="flex items-center gap-2 text-[#374151] dark:text-[#D1D5DB]">
                <input
                  type="checkbox"
                  checked={waitingRoomEnabled}
                  onChange={(e) => setWaitingRoomEnabled(e.target.checked)}
                />
                Waiting room (host admits guests/invitees)
              </label>
              <label className="flex items-center gap-2 text-[#374151] dark:text-[#D1D5DB]">
                <input
                  type="checkbox"
                  checked={allowScreenShare}
                  onChange={(e) => setAllowScreenShare(e.target.checked)}
                />
                Allow participants to present
              </label>
              <label className="flex items-center gap-2 text-[#374151] dark:text-[#D1D5DB]">
                <input
                  type="checkbox"
                  checked={allowChat}
                  onChange={(e) => setAllowChat(e.target.checked)}
                />
                Allow in-meeting chat
              </label>
              <label className="flex items-center gap-2 text-[#374151] dark:text-[#D1D5DB]">
                <input
                  type="checkbox"
                  checked={allowGuestHistory}
                  onChange={(e) => setAllowGuestHistory(e.target.checked)}
                />
                Allow guests to view post-call history
              </label>
              <label
                className={cn(
                  "flex items-center gap-2",
                  isE2ee
                    ? "text-[#9CA3AF] line-through"
                    : "text-[#374151] dark:text-[#D1D5DB]"
                )}
              >
                <input
                  type="checkbox"
                  disabled={isE2ee}
                  checked={!isE2ee && autoTranscribe}
                  onChange={(e) => setAutoTranscribe(e.target.checked)}
                />
                Auto-enable saved transcript
              </label>
              <label
                className={cn(
                  "flex items-center gap-2",
                  isE2ee
                    ? "text-[#9CA3AF] line-through"
                    : "text-[#374151] dark:text-[#D1D5DB]"
                )}
              >
                <input
                  type="checkbox"
                  disabled={isE2ee}
                  checked={!isE2ee && autoRecord}
                  onChange={(e) => setAutoRecord(e.target.checked)}
                />
                Auto-record on start (policy)
              </label>
            </div>

            {capabilities?.e2eeSupported && (
              <div className="mt-3 flex items-center justify-between rounded-xl border border-[#E2E6EE] bg-white px-3 py-2 dark:border-white/[0.08] dark:bg-black/20">
                <div className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
                  <div>
                    <p className="text-xs font-medium text-[#181B22] dark:text-white">
                      End-to-End Encryption (E2EE)
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#9AA1AD]">
                      Disables cloud recording, server transcription, AI notes, SIP, and RTMP.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isE2ee}
                  onChange={(e) =>
                    setEncryptionMode(
                      e.target.checked ? "E2EE" : "STANDARD_DTLS"
                    )
                  }
                />
              </div>
            )}
          </div>

          {/* Invite Teammates & Guest Emails */}
          {users.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                  <Users className="h-3.5 w-3.5" />
                  Invite teammates ({selectedUserIds.length} of {users.length} selected)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={filteredUsers.length === 0}
                    onClick={toggleSelectAllFiltered}
                    className="rounded-full border border-[#E2E6EE] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#374151] transition-colors hover:border-[#B55E27]/50 hover:text-[#B55E27] disabled:opacity-40 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#D1D5DB] dark:hover:border-[#E29763]/50 dark:hover:text-[#E29763]"
                  >
                    {allFilteredSelected
                      ? inviteSearch.trim() || inviteFilter !== "ALL"
                        ? `Deselect filtered (${filteredUsers.length})`
                        : "Deselect all"
                      : inviteSearch.trim() || inviteFilter !== "ALL"
                        ? `Select filtered (${filteredUsers.length})`
                        : `Select all (${users.length})`}
                  </button>
                  {selectedUserIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedUserIds([])}
                      className="rounded-full px-2 py-0.5 text-[11px] font-medium text-[#737987] transition-colors hover:text-red-600 dark:text-[#9AA1AD] dark:hover:text-red-400"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                  <input
                    type="text"
                    value={inviteSearch}
                    onChange={(e) => setInviteSearch(e.target.value)}
                    placeholder="Search teammates by name, email, or department..."
                    className="h-8 w-full rounded-xl border border-[#E2E6EE] bg-white pl-8 pr-7 text-xs text-[#181B22] placeholder:text-[#9CA3AF] focus:border-[#B55E27] focus:outline-none dark:border-white/[0.1] dark:bg-[#111318] dark:text-[#F4F6FA] dark:focus:border-[#E29763]"
                  />
                  {inviteSearch && (
                    <button
                      type="button"
                      onClick={() => setInviteSearch("")}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#9CA3AF] hover:text-[#20232B] dark:hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <select
                  value={inviteFilter}
                  onChange={(e) => setInviteFilter(e.target.value)}
                  aria-label="Filter teammates"
                  className="h-8 rounded-xl border border-[#E2E6EE] bg-white px-2.5 text-xs text-[#181B22] focus:border-[#B55E27] focus:outline-none dark:border-white/[0.1] dark:bg-[#111318] dark:text-[#F4F6FA] dark:focus:border-[#E29763]"
                >
                  <option value="ALL">All teammates ({users.length})</option>
                  <option value="SELECTED">
                    Selected ({selectedUserIds.length})
                  </option>
                  <option value="UNSELECTED">
                    Unselected ({users.length - selectedUserIds.length})
                  </option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      Dept: {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[#E2E6EE] p-2 dark:border-white/[0.08]">
                {filteredUsers.length === 0 ? (
                  <p className="w-full py-3 text-center text-xs text-[#737987] dark:text-[#9AA1AD]">
                    No teammates match your filter.
                  </p>
                ) : (
                  filteredUsers.map((u) => {
                    const active = selectedUserIds.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => toggleUser(u.id)}
                        title={
                          u.departmentName
                            ? `${u.name} · ${u.departmentName}`
                            : u.email
                        }
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                          active
                            ? "bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#1A120C]"
                            : "bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB] dark:bg-white/[0.06] dark:text-[#D1D5DB] dark:hover:bg-white/[0.12]"
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {u.name}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {accessPolicy !== "WORKSPACE_ONLY" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                External guest emails (comma-separated, creates expiring invite tokens)
              </label>
              <Input
                value={guestEmailsRaw}
                onChange={(e) => setGuestEmailsRaw(e.target.value)}
                placeholder="client@company.com, partner@agency.io"
                className="rounded-xl"
              />
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#EAECF0] pt-4 dark:border-white/[0.08]">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="rounded-full"
          >
            <X className="mr-1.5 h-3.5 w-3.5" />
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleSubmit(false)}
            disabled={saving}
            className="rounded-full"
          >
            <CalendarClock className="mr-1.5 h-3.5 w-3.5" />
            Schedule
          </Button>
          <Button
            type="button"
            onClick={() => void handleSubmit(true)}
            disabled={saving}
            className="rounded-full bg-[#B55E27] text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EEAB7A]"
          >
            <Video className="mr-1.5 h-3.5 w-3.5" />
            Start now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
