"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, ExternalLink, Video } from "@/components/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ScheduleMeetingDialog } from "@/components/meetings/schedule-meeting-dialog";
import type { MeetingSummaryDTO } from "@/lib/meetings/types";

/**
 * Reusable contextual launcher & artifact finder for Projects and Tasks.
 */
export function ContextMeetingsBar({
  projectId,
  taskId,
  defaultTitle,
  compact = false,
}: {
  projectId?: string | null;
  taskId?: string | null;
  defaultTitle: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [meetings, setMeetings] = useState<MeetingSummaryDTO[]>([]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (taskId) params.set("taskId", taskId);
    else if (projectId) params.set("projectId", projectId);
    const res = await fetch(`/api/meetings?${params.toString()}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const json = (await res.json()) as { data?: MeetingSummaryDTO[] };
    if (json.data) setMeetings(json.data);
  }, [projectId, taskId]);

  useEffect(() => {
    void load();
  }, [load]);

  const startNow = async () => {
    setStarting(true);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: defaultTitle,
          startNow: true,
          projectId: projectId ?? null,
          taskId: taskId ?? null,
          accessPolicy: "WORKSPACE_ONLY",
          waitingRoomEnabled: false,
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
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E4E8F0] bg-white/80 p-3 dark:border-white/[0.08] dark:bg-white/[0.02]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Video className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
          <span className="text-xs font-semibold text-[#181B22] dark:text-[#F4F6FA]">
            Meetings {meetings.length > 0 ? `(${meetings.length})` : ""}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setScheduleOpen(true)}
            className="h-7 rounded-full px-2.5 text-[11px]"
          >
            <CalendarClock className="mr-1 h-3 w-3" />
            Schedule
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={starting}
            onClick={() => void startNow()}
            className="h-7 rounded-full bg-[#B55E27] px-3 text-[11px] text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C]"
          >
            <Video className="mr-1 h-3 w-3" />
            {starting ? "Starting..." : "Meet now"}
          </Button>
        </div>
      </div>

      {meetings.length > 0 && (
        <div className="mt-2.5 space-y-1.5">
          {meetings.slice(0, compact ? 3 : 5).map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F8FB] px-2.5 py-1.5 text-xs dark:bg-white/[0.04]"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-[#181B22] dark:text-[#F4F6FA]">
                  {m.title}
                </p>
                <p className="text-[10.5px] text-[#737987] dark:text-[#969DA9]">
                  {m.status === "LIVE"
                    ? `Live · ${m.liveParticipantCount} in call`
                    : m.status}
                  {m.hasRecording || m.hasTranscript || m.hasAiNotes
                    ? " · Artifacts available"
                    : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Link
                  href={`/meetings/${m.id}`}
                  className="rounded-full border border-[#DCE1EA] px-2 py-0.5 text-[10.5px] font-medium text-[#374151] hover:bg-white dark:border-white/[0.10] dark:text-[#D5DAE4]"
                >
                  <ExternalLink className="inline h-2.5 w-2.5 mr-0.5" />
                  Summary
                </Link>
                {(m.status === "LIVE" || m.status === "SCHEDULED") && (
                  <Link
                    href={`/meet/${m.code}`}
                    className="rounded-full bg-[#B55E27] px-2.5 py-0.5 text-[10.5px] font-semibold text-white dark:bg-[#E29763] dark:text-[#1A120C]"
                  >
                    Join
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ScheduleMeetingDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        defaultProjectId={projectId ?? null}
        defaultTaskId={taskId ?? null}
        defaultTitle={defaultTitle}
        onCreated={() => void load()}
      />
    </div>
  );
}
