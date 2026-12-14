"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  Check,
  Lock,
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
  users?: { id: string; name: string; email: string }[];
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
  const [guestEmailsRaw, setGuestEmailsRaw] = useState("");
  const [saving, setSaving] = useState(false);

  const isE2ee = encryptionMode === "E2EE";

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
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                <Users className="h-3.5 w-3.5" />
                Invite teammates ({selectedUserIds.length} selected)
              </label>
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[#E2E6EE] p-2 dark:border-white/[0.08]">
                {users.slice(0, 30).map((u) => {
                  const active = selectedUserIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleUser(u.id)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#1A120C]"
                          : "bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB] dark:bg-white/[0.06] dark:text-[#D1D5DB]"
                      )}
                    >
                      {active && <Check className="h-3 w-3" />}
                      {u.name}
                    </button>
                  );
                })}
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
