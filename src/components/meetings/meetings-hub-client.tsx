"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  CalendarClock,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Video,
} from "@/components/icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScheduleMeetingDialog } from "@/components/meetings/schedule-meeting-dialog";
import type {
  MeetingCapabilities,
  MeetingSummaryDTO,
} from "@/lib/meetings/types";

function parseJoinCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/meet\/([a-z0-9-]+)/i);
  if (match) return match[1].toLowerCase();
  const clean = trimmed.replace(/\s+/g, "").toLowerCase();
  if (/^[a-z0-9-]{4,40}$/.test(clean)) return clean;
  return null;
}

export function MeetingsHubClient({
  initialMeetings,
  initialCapabilities,
  projects,
  users,
  currentUserId,
}: {
  initialMeetings: MeetingSummaryDTO[];
  initialCapabilities: MeetingCapabilities;
  projects: { id: string; code: string; name: string }[];
  users: {
    id: string;
    name: string;
    email: string;
    designation?: string | null;
    departmentName?: string | null;
  }[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [meetings, setMeetings] = useState<MeetingSummaryDTO[]>(initialMeetings);
  const [capabilities, setCapabilities] =
    useState<MeetingCapabilities>(initialCapabilities);
  const [tab, setTab] = useState<"upcoming" | "past" | "capabilities">(
    "upcoming"
  );
  const [search, setSearch] = useState("");
  const [joinInput, setJoinInput] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [startingInstant, setStartingInstant] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/meetings?scope=all", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: MeetingSummaryDTO[];
        capabilities?: MeetingCapabilities;
      };
      if (json.data) setMeetings(json.data);
      if (json.capabilities) setCapabilities(json.capabilities);
    } catch {
      // ignore transient refresh error
    }
  }, []);

  useEffect(() => {
    const t = setInterval(() => void refresh(), 25_000);
    return () => clearInterval(t);
  }, [refresh]);

  const startInstantMeeting = async () => {
    setStartingInstant(true);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Instant Taskquay Meeting",
          startNow: true,
          accessPolicy: "GUEST_ALLOWED",
          waitingRoomEnabled: true,
        }),
      });
      const json = (await res.json()) as {
        data?: MeetingSummaryDTO;
        error?: string;
      };
      if (!res.ok || !json.data) {
        toast.error(json.error || "Could not start meeting");
        return;
      }
      router.push(`/meet/${json.data.code}`);
    } catch {
      toast.error("Failed to create meeting room");
    } finally {
      setStartingInstant(false);
    }
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const code = parseJoinCode(joinInput);
    if (!code) {
      toast.error("Enter a valid meeting code (e.g. abc-defg-hij) or link");
      return;
    }
    router.push(`/meet/${code}`);
  };

  const copyMeetingLink = async (m: MeetingSummaryDTO) => {
    const url = `${window.location.origin}/meet/${m.code}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedId(m.id);
    toast.success("Meeting link copied");
    setTimeout(() => setCopiedId((prev) => (prev === m.id ? null : prev)), 2000);
  };

  const cancelMeeting = async (m: MeetingSummaryDTO) => {
    const res = await fetch(`/api/meetings/${m.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Meeting cancelled");
      void refresh();
    } else {
      toast.error("Could not cancel meeting");
    }
  };

  const filtered = meetings.filter((m) => {
    if (search.trim()) {
      const q = search.toLowerCase();
      const hit =
        m.title.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.project?.name.toLowerCase().includes(q) ||
        m.task?.title.toLowerCase().includes(q);
      if (!hit) return false;
    }
    if (tab === "upcoming") {
      return m.status === "LIVE" || m.status === "SCHEDULED";
    }
    if (tab === "past") {
      return m.status === "ENDED" || m.status === "CANCELLED";
    }
    return true;
  });

  const liveCount = meetings.filter((m) => m.status === "LIVE").length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header & Primary Actions */}
      <div className="flex flex-col justify-between gap-4 rounded-[24px] border border-[#E4E8F0] bg-white p-6 shadow-subtle dark:border-white/[0.08] dark:bg-[#12141A] lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[#181B22] dark:text-[#F4F6FA]">
              Taskquay Meetings
            </h1>
            {liveCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {liveCount} live
              </span>
            )}
          </div>
          <p className="text-sm text-[#6B7280] dark:text-[#9AA1AD]">
            Video meetings linked directly to your Taskquay projects, tasks, recordings, and grounded transcripts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            onClick={() => void startInstantMeeting()}
            disabled={startingInstant}
            className="rounded-full bg-[#B55E27] px-5 text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EEAB7A]"
          >
            <Video className="mr-2 h-4 w-4" />
            {startingInstant ? "Starting..." : "Start now"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setScheduleOpen(true)}
            className="rounded-full border-[#DCE1EA] px-5 dark:border-white/[0.12]"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Schedule
          </Button>
        </div>
      </div>

      {/* Join by Code / Link + Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-full border border-[#E4E8F0] bg-white p-1 dark:border-white/[0.08] dark:bg-[#12141A]">
          {(
            [
              { id: "upcoming", label: "Upcoming & Live" },
              { id: "past", label: "Past & Artifacts" },
              { id: "capabilities", label: "System & Capabilities" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                tab === t.id
                  ? "bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#1A120C]"
                  : "text-[#6B7280] hover:text-[#181B22] dark:text-[#9AA1AD] dark:hover:text-white"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleJoinCode} className="flex items-center gap-2">
          <div className="relative">
            <Input
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="Enter code or paste link..."
              className="h-9 w-56 rounded-full pl-3.5 pr-3 text-xs sm:w-64"
            />
          </div>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="h-9 rounded-full px-4 text-xs font-semibold"
          >
            Join
          </Button>
        </form>
      </div>

      {tab === "capabilities" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              title: "Media Transport",
              status: capabilities.livekitConfigured
                ? "LiveKit SFU Active"
                : "Built-in WebRTC Mesh Active",
              ok: true,
              detail: capabilities.livekitConfigured
                ? "Short-lived server-issued LiveKit JWTs with role-scoped publish grants."
                : "Works out of the box for small rooms. Add LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET for large SFU rooms.",
            },
            {
              title: "TURN Relay",
              status: capabilities.turnConfigured ? "Configured" : "STUN Only",
              ok: capabilities.turnConfigured,
              detail:
                "Set TURN_URL, TURN_USERNAME, and TURN_CREDENTIAL for strict corporate NAT traversal.",
            },
            {
              title: "Cloud Recording & Egress",
              status: capabilities.cloudRecordingConfigured
                ? "LiveKit Egress Enabled"
                : "Authorized Local Capture",
              ok: capabilities.cloudRecordingConfigured,
              detail:
                "Enable LIVEKIT_EGRESS_ENABLED=true with LiveKit Egress for server MP4 recording. Local authorized host recording is active now.",
            },
            {
              title: "AI Notes & Transcript Q&A",
              status: capabilities.aiCloudConfigured
                ? `Cloud AI (${capabilities.aiProvider})`
                : "Grounded Extractive Local",
              ok: true,
              detail:
                "Strictly grounded in saved timestamps. Set GROQ_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY for LLM summarization.",
            },
            {
              title: "Phone Dial-in / Dial-out (SIP)",
              status: capabilities.sipDialInConfigured
                ? "Configured"
                : "Waiting on SIP Trunk",
              ok: capabilities.sipDialInConfigured,
              detail:
                "Configure LIVEKIT_SIP_TRUNK_ID alongside LiveKit credentials to enable PSTN/SIP dial-out.",
            },
            {
              title: "Calendar & RTMP Streaming",
              status:
                capabilities.googleCalendarConfigured ||
                capabilities.outlookCalendarConfigured
                  ? "OAuth Configured + ICS"
                  : "ICS Invitations Ready",
              ok: true,
              detail:
                "Downloadable RFC 5545 .ics invites work for every meeting. Set GOOGLE_CALENDAR_* / MICROSOFT_* for OAuth sync.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[20px] border border-[#E4E8F0] bg-white p-4 dark:border-white/[0.08] dark:bg-[#12141A]"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#181B22] dark:text-[#F4F6FA]">
                  {item.title}
                </h3>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                    item.ok
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  )}
                >
                  {item.status}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#6B7280] dark:text-[#9AA1AD]">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter meetings by title, code, or project..."
              className="h-9 rounded-full pl-9 text-xs"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-[#DCE1EA] bg-white/70 p-10 text-center dark:border-white/[0.10] dark:bg-[#12141A]/60">
              <Video className="mx-auto h-8 w-8 text-[#B55E27] dark:text-[#E29763]" />
              <p className="mt-3 text-sm font-semibold text-[#181B22] dark:text-white">
                {tab === "upcoming"
                  ? "No upcoming meetings scheduled"
                  : "No past meetings yet"}
              </p>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9AA1AD]">
                Start an instant room or schedule one linked to any Taskquay project or task.
              </p>
            </div>
          ) : (
            <div className="grid gap-3.5 md:grid-cols-2">
              {filtered.map((m) => {
                const isLive = m.status === "LIVE";
                const isPast = m.status === "ENDED" || m.status === "CANCELLED";
                const isHost = m.hostId === currentUserId;
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "flex flex-col justify-between gap-3 rounded-[22px] border bg-white p-4 transition-all dark:bg-[#12141A]",
                      isLive
                        ? "border-emerald-500/40 shadow-[0_12px_30px_-18px_rgba(16,185,129,0.45)]"
                        : "border-[#E4E8F0] dark:border-white/[0.08]"
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isLive ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                                Live · {m.liveParticipantCount} in call
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10.5px] font-semibold text-[#525866] dark:bg-white/[0.06] dark:text-[#A0A7B4]">
                                {m.status}
                              </span>
                            )}
                            <span className="font-mono text-[11px] text-[#8B919E]">
                              {m.code}
                            </span>
                            {m.encryptionMode === "E2EE" && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#B55E27]/12 px-2 py-0.5 text-[10px] font-semibold text-[#B55E27] dark:bg-[#E29763]/15 dark:text-[#E29763]">
                                <Lock className="h-2.5 w-2.5" />
                                E2EE
                              </span>
                            )}
                          </div>
                          <h3 className="mt-1 truncate text-[15px] font-semibold text-[#181B22] dark:text-[#F4F6FA]">
                            {m.title}
                          </h3>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7280] dark:text-[#9AA1AD]">
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {format(new Date(m.startsAt), "EEE, MMM d · h:mm a")}{" "}
                          ({m.durationMin}m · {m.timezone})
                        </span>
                        {m.recurrence !== "NONE" && (
                          <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10.5px] dark:bg-white/[0.06]">
                            {m.recurrence}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#E4E8F0] px-2 py-0.5 text-[#525866] dark:border-white/[0.08] dark:text-[#A0A7B4]">
                          <ShieldCheck className="h-3 w-3" />
                          {m.accessPolicy === "WORKSPACE_ONLY"
                            ? "Workspace"
                            : m.accessPolicy === "INVITED_ONLY"
                            ? "Invited only"
                            : "Guests allowed"}
                        </span>
                        {m.project && (
                          <Link
                            href={`/projects/${m.project.id}`}
                            className="inline-flex items-center gap-1 rounded-full bg-[#FBF2EC] px-2 py-0.5 font-medium text-[#9E4F1E] hover:underline dark:bg-[#E29763]/15 dark:text-[#E29763]"
                          >
                            {m.project.code} · {m.project.name}
                          </Link>
                        )}
                        {m.task && (
                          <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 font-medium text-[#374151] dark:bg-white/[0.07] dark:text-[#D1D5DB]">
                            {m.task.taskKey}
                          </span>
                        )}
                        {(m.hasRecording || m.hasTranscript || m.hasAiNotes) && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                            <FileText className="h-3 w-3" />
                            Artifacts ready
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F2F6] pt-3 dark:border-white/[0.06]">
                      <div className="flex items-center gap-1.5 text-[11.5px] text-[#737987] dark:text-[#969DA9]">
                        <Users className="h-3.5 w-3.5" />
                        Host: {m.host.name}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copyMeetingLink(m)}
                          title="Copy join link"
                          className="rounded-full border border-[#E2E6EE] p-1.5 text-[#525866] hover:bg-[#F5F6F8] dark:border-white/[0.10] dark:text-[#A0A7B4] dark:hover:bg-white/[0.06]"
                        >
                          {copiedId === m.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <a
                          href={`/api/meetings/${m.id}/integrations?format=ics`}
                          title="Download .ics calendar invite"
                          className="rounded-full border border-[#E2E6EE] p-1.5 text-[#525866] hover:bg-[#F5F6F8] dark:border-white/[0.10] dark:text-[#A0A7B4] dark:hover:bg-white/[0.06]"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                        <Link
                          href={`/meetings/${m.id}`}
                          title="Meeting details, recordings & AI notes"
                          className="inline-flex items-center gap-1 rounded-full border border-[#E2E6EE] px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F5F6F8] dark:border-white/[0.10] dark:text-[#D5DAE4] dark:hover:bg-white/[0.06]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Summary
                        </Link>
                        {!isPast && (
                          <Link
                            href={`/meet/${m.code}`}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#B55E27] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EEAB7A]"
                          >
                            <Video className="h-3.5 w-3.5" />
                            {isLive ? "Join live" : "Join"}
                          </Link>
                        )}
                        {isHost && !isPast && (
                          <button
                            type="button"
                            onClick={() => void cancelMeeting(m)}
                            title="Cancel meeting"
                            className="rounded-full p-1.5 text-[#9CA3AF] hover:bg-red-500/10 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <ScheduleMeetingDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        projects={projects}
        users={users}
        capabilities={capabilities}
        onCreated={() => void refresh()}
      />
    </div>
  );
}
