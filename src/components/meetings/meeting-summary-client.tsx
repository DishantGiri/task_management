"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Search,
  Sparkles,
  Trash2,
  Users,
  Video,
} from "@/components/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  MeetingAiActionItem,
  MeetingAiNoteDTO,
  MeetingParticipantDTO,
  MeetingPollDTO,
  MeetingQaItemDTO,
  MeetingRecordingDTO,
  MeetingSummaryDTO,
  MeetingTranscriptSegmentDTO,
} from "@/lib/meetings/types";

function formatOffsetTimestamp(offsetSec: number): string {
  const s = Math.max(0, Math.floor(offsetSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(rem).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function MeetingSummaryClient({
  meeting,
  isHost,
  initialRecordings,
  initialTranscript,
  initialAiNotes,
  participants,
  polls,
  qaItems,
  projects,
  users,
}: {
  meeting: MeetingSummaryDTO;
  isHost: boolean;
  initialRecordings: MeetingRecordingDTO[];
  initialTranscript: MeetingTranscriptSegmentDTO[];
  initialAiNotes: MeetingAiNoteDTO[];
  participants: MeetingParticipantDTO[];
  polls: MeetingPollDTO[];
  qaItems: MeetingQaItemDTO[];
  projects: { id: string; code: string; name: string }[];
  users: { id: string; name: string }[];
}) {
  const [recordings, setRecordings] =
    useState<MeetingRecordingDTO[]>(initialRecordings);
  const [aiNotes, setAiNotes] = useState<MeetingAiNoteDTO[]>(initialAiNotes);
  const [generatingAi, setGeneratingAi] = useState(false);

  const [transcriptQuery, setTranscriptQuery] = useState("");
  const [askInput, setAskInput] = useState("");
  const [asking, setAsking] = useState(false);
  const [askAnswer, setAskAnswer] = useState<{
    answer: string;
    citations: { timestampSec: number; speaker: string; quote: string }[];
    provider: string;
  } | null>(null);

  // User-editable confirmation drafts before converting AI action items into Taskquay tasks
  const [draftEdits, setDraftEdits] = useState<
    Record<
      string,
      {
        title: string;
        projectId: string;
        assigneeId: string;
        priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
        dueDate: string;
      }
    >
  >({});
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const isE2ee = meeting.encryptionMode === "E2EE";
  const latestNote = aiNotes[0] ?? null;

  const filteredTranscript = initialTranscript.filter((s) => {
    if (!transcriptQuery.trim()) return true;
    const q = transcriptQuery.toLowerCase();
    return (
      s.text.toLowerCase().includes(q) ||
      s.speakerName.toLowerCase().includes(q)
    );
  });

  const handleGenerateAi = async () => {
    setGeneratingAi(true);
    try {
      const res = await fetch(`/api/meetings/${meeting.id}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate" }),
      });
      const json = (await res.json()) as {
        data?: MeetingAiNoteDTO;
        error?: string;
      };
      if (!res.ok || !json.data) {
        toast.error(json.error || "Could not generate notes");
        return;
      }
      setAiNotes((prev) => [json.data!, ...prev]);
      toast.success("Grounded meeting notes generated");
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleAskTranscript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askInput.trim() || asking) return;
    setAsking(true);
    try {
      const res = await fetch(`/api/meetings/${meeting.id}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ask", question: askInput.trim() }),
      });
      const json = (await res.json()) as {
        data?: {
          answer: string;
          citations: { timestampSec: number; speaker: string; quote: string }[];
          provider: string;
        };
        error?: string;
      };
      if (!res.ok || !json.data) {
        toast.error(json.error || "Could not answer question");
        return;
      }
      setAskAnswer(json.data);
    } finally {
      setAsking(false);
    }
  };

  const handleConfirmCreateTask = async (
    noteId: string,
    item: MeetingAiActionItem
  ) => {
    const draft = draftEdits[item.id] ?? {
      title: item.title,
      projectId: meeting.project?.id || projects[0]?.id || "",
      assigneeId: "",
      priority: "MEDIUM" as const,
      dueDate: "",
    };
    if (!draft.projectId) {
      toast.error("Select a Taskquay project first");
      return;
    }
    setConvertingId(item.id);
    try {
      const res = await fetch(`/api/meetings/${meeting.id}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create-task",
          noteId,
          actionItemId: item.id,
          projectId: draft.projectId,
          title: draft.title.trim() || item.title,
          assigneeId: draft.assigneeId || null,
          priority: draft.priority,
          dueDate: draft.dueDate || null,
          confirmed: true,
        }),
      });
      const json = (await res.json()) as {
        data?: { id: string; taskKey: string; title: string };
        error?: string;
      };
      if (!res.ok || !json.data) {
        toast.error(json.error || "Failed to create task");
        return;
      }
      toast.success(`Created task ${json.data.taskKey}`);
      setAiNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                actionItems: n.actionItems.map((a) =>
                  a.id === item.id
                    ? { ...a, convertedTaskId: json.data!.id, title: draft.title }
                    : a
                ),
              }
            : n
        )
      );
    } finally {
      setConvertingId(null);
    }
  };

  const deleteRecording = async (recId: string) => {
    const res = await fetch(`/api/meetings/${meeting.id}/recordings/${recId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Recording deleted permanently");
      setRecordings((prev) =>
        prev.map((r) =>
          r.id === recId
            ? { ...r, status: "DELETED", playbackUrl: null, downloadUrl: null }
            : r
        )
      );
    } else {
      toast.error("Could not delete recording");
    }
  };

  const exportAttendanceCsv = () => {
    const header = "Name,Email,Role,Status,Joined At,Left At,Duration (sec)\n";
    const rows = participants
      .map(
        (p) =>
          `"${p.displayName.replace(/"/g, '""')}","${p.email || ""}","${p.role}","${p.status}","${p.joinedAt || ""}","${p.leftAt || ""}",${p.totalDurationSec}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${meeting.code}-attendance.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportTranscriptTxt = () => {
    const body = initialTranscript
      .map(
        (s) => `[${formatOffsetTimestamp(s.offsetSec)}] ${s.speakerName}: ${s.text}`
      )
      .join("\n");
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${meeting.code}-transcript.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/meetings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] hover:text-[#181B22] dark:text-[#9AA1AD] dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Meetings
        </Link>
        <div className="flex items-center gap-2">
          <a
            href={`/api/meetings/${meeting.id}/integrations?format=ics`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1EA] px-3.5 py-1.5 text-xs font-medium dark:border-white/[0.10]"
          >
            <Download className="h-3.5 w-3.5" />
            ICS Invite
          </a>
          {(meeting.status === "LIVE" || meeting.status === "SCHEDULED") && (
            <Link href={`/meet/${meeting.code}`}>
              <Button className="rounded-full bg-[#B55E27] text-xs text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C]">
                <Video className="mr-1.5 h-3.5 w-3.5" />
                Join Room
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Header Card */}
      <div className="rounded-[24px] border border-[#E4E8F0] bg-white p-6 dark:border-white/[0.08] dark:bg-[#12141A]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 font-semibold text-[#525866] dark:bg-white/[0.08] dark:text-[#D5DAE4]">
            {meeting.status}
          </span>
          <span className="font-mono text-[#737987]">{meeting.code}</span>
          {isE2ee && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#B55E27]/15 px-2.5 py-0.5 font-semibold text-[#B55E27] dark:bg-[#E29763]/20 dark:text-[#E29763]">
              <Lock className="h-3 w-3" />
              E2EE Room
            </span>
          )}
          {meeting.project && (
            <Link
              href={`/projects/${meeting.project.id}`}
              className="rounded-full bg-[#FBF2EC] px-2.5 py-0.5 font-medium text-[#9E4F1E] dark:bg-[#E29763]/15 dark:text-[#E29763]"
            >
              Project: {meeting.project.name}
            </Link>
          )}
        </div>
        <h1 className="mt-2 text-2xl font-semibold text-[#181B22] dark:text-[#F4F6FA]">
          {meeting.title}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#6B7280] dark:text-[#9AA1AD]">
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" />
            {format(new Date(meeting.startsAt), "PPPp")} ({meeting.timezone})
          </span>
          <span>Host: {meeting.host.name}</span>
          <span>Retention: {meeting.retentionDays} days</span>
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Recordings + AI Notes & Action Items */}
        <div className="space-y-6 lg:col-span-7">
          {/* Recordings */}
          <section className="rounded-[22px] border border-[#E4E8F0] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12141A]">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Video className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
              Recordings ({recordings.length})
            </h2>
            {recordings.length === 0 ? (
              <p className="mt-2 text-xs text-[#737987] dark:text-[#9AA1AD]">
                {isE2ee
                  ? "Cloud/server recording is disabled in End-to-End Encrypted rooms."
                  : "No recordings captured for this meeting."}
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {recordings.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-2xl border border-[#EAECF0] p-3.5 dark:border-white/[0.08]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold">
                        Status: {rec.status} ({rec.provider})
                      </span>
                      <div className="flex items-center gap-1.5">
                        {rec.downloadUrl && (
                          <a
                            href={rec.downloadUrl}
                            className="inline-flex items-center gap-1 rounded-full border border-[#DCE1EA] px-2.5 py-1 text-[11px] font-medium dark:border-white/[0.12]"
                          >
                            <Download className="h-3 w-3" />
                            Download
                          </a>
                        )}
                        {isHost && rec.status !== "DELETED" && (
                          <button
                            type="button"
                            onClick={() => void deleteRecording(rec.id)}
                            className="rounded-full p-1 text-red-500 hover:bg-red-500/10"
                            title="Delete recording permanently"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {rec.playbackUrl && (
                      <video
                        controls
                        src={rec.playbackUrl}
                        className="mt-3 aspect-video w-full rounded-xl bg-black"
                      />
                    )}
                    {rec.status === "DELETED" && (
                      <p className="mt-2 text-xs text-[#9CA3AF]">
                        Deleted — playback and download links are permanently revoked.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Grounded AI Notes, Decisions & Reviewable Action Items */}
          <section className="rounded-[22px] border border-[#E4E8F0] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12141A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
                Meeting Notes, Decisions & Action Items
              </h2>
              {!isE2ee && meeting.allowAiNotes && (
                <Button
                  type="button"
                  size="sm"
                  disabled={generatingAi}
                  onClick={() => void handleGenerateAi()}
                  className="rounded-full bg-[#B55E27] text-xs text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C]"
                >
                  {generatingAi ? "Generating..." : "Generate Grounded Notes"}
                </Button>
              )}
            </div>

            {isE2ee ? (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                AI processing is strictly disabled in E2EE meetings.
              </p>
            ) : !latestNote ? (
              <p className="mt-2 text-xs text-[#737987] dark:text-[#9AA1AD]">
                Generate grounded notes from the authorized saved transcript. Action items always require your review and confirmation before creating Taskquay tasks.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-2xl bg-[#F8FAFC] p-3.5 text-xs leading-relaxed whitespace-pre-wrap dark:bg-white/[0.03]">
                  <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#8B919E]">
                    Summary ({latestNote.provider})
                  </p>
                  {latestNote.summary}
                </div>

                {latestNote.decisions.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold">Recorded Decisions</p>
                    {latestNote.decisions.map((d, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#EAECF0] p-2.5 text-xs dark:border-white/[0.08]"
                      >
                        <p className="font-medium">{d.text}</p>
                        <p className="mt-1 text-[11px] text-[#737987]">
                          [{formatOffsetTimestamp(d.timestampSec)}] {d.speaker}: &ldquo;{d.sourceQuote}&rdquo;
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {latestNote.actionItems.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold">
                      Suggested Action Items (Review & Confirm to Create Task)
                    </p>
                    {latestNote.actionItems.map((item) => {
                      const draft = draftEdits[item.id] ?? {
                        title: item.title,
                        projectId: meeting.project?.id || projects[0]?.id || "",
                        assigneeId: "",
                        priority: "MEDIUM" as const,
                        dueDate: "",
                      };
                      const updateDraft = (patch: Partial<typeof draft>) =>
                        setDraftEdits((prev) => ({
                          ...prev,
                          [item.id]: { ...draft, ...patch },
                        }));

                      return (
                        <div
                          key={item.id}
                          className="space-y-2 rounded-2xl border border-[#EAECF0] p-3 text-xs dark:border-white/[0.08]"
                        >
                          <p className="text-[11px] text-[#737987]">
                            Source [{formatOffsetTimestamp(item.timestampSec)}]: &ldquo;{item.sourceQuote}&rdquo;
                            {item.suggestedAssigneeName
                              ? ` · Mentioned: ${item.suggestedAssigneeName}`
                              : ""}
                          </p>
                          {item.convertedTaskId ? (
                            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" />
                              <span className="font-semibold">
                                Converted to Taskquay task
                              </span>
                            </div>
                          ) : (
                            <>
                              <Input
                                value={draft.title}
                                onChange={(e) =>
                                  updateDraft({ title: e.target.value })
                                }
                                className="h-8 rounded-xl text-xs"
                              />
                              <div className="grid gap-2 sm:grid-cols-3">
                                <select
                                  value={draft.projectId}
                                  onChange={(e) =>
                                    updateDraft({ projectId: e.target.value })
                                  }
                                  className="h-8 rounded-lg border border-[#DCE1EA] bg-white px-2 text-xs dark:border-white/[0.10] dark:bg-[#1A1D25]"
                                >
                                  {projects.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={draft.assigneeId}
                                  onChange={(e) =>
                                    updateDraft({ assigneeId: e.target.value })
                                  }
                                  className="h-8 rounded-lg border border-[#DCE1EA] bg-white px-2 text-xs dark:border-white/[0.10] dark:bg-[#1A1D25]"
                                >
                                  <option value="">Unassigned</option>
                                  {users.map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {u.name}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="date"
                                  value={draft.dueDate}
                                  onChange={(e) =>
                                    updateDraft({ dueDate: e.target.value })
                                  }
                                  className="h-8 rounded-lg border border-[#DCE1EA] bg-white px-2 text-xs dark:border-white/[0.10] dark:bg-[#1A1D25]"
                                />
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                disabled={convertingId === item.id}
                                onClick={() =>
                                  void handleConfirmCreateTask(
                                    latestNote.id,
                                    item
                                  )
                                }
                                className="h-8 rounded-full bg-[#B55E27] px-3.5 text-xs text-white dark:bg-[#E29763] dark:text-[#1A120C]"
                              >
                                <Check className="mr-1 h-3.5 w-3.5" />
                                Confirm & Create Task
                              </Button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Ask about transcript */}
            {!isE2ee && initialTranscript.length > 0 && (
              <div className="mt-5 border-t border-[#EAECF0] pt-4 dark:border-white/[0.08]">
                <p className="mb-2 text-xs font-semibold">
                  Ask about this transcript
                </p>
                <form onSubmit={handleAskTranscript} className="flex gap-2">
                  <Input
                    value={askInput}
                    onChange={(e) => setAskInput(e.target.value)}
                    placeholder="e.g. What did we decide about the API deadline?"
                    className="h-9 rounded-full text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={asking}
                    className="h-9 rounded-full px-4 text-xs"
                  >
                    {asking ? "..." : "Ask"}
                  </Button>
                </form>
                {askAnswer && (
                  <div className="mt-3 space-y-2 rounded-2xl bg-[#F8FAFC] p-3 text-xs dark:bg-white/[0.03]">
                    <p className="whitespace-pre-wrap">{askAnswer.answer}</p>
                    {askAnswer.citations.length > 0 && (
                      <div className="space-y-1 border-t border-[#EAECF0] pt-2 text-[11px] text-[#6B7280] dark:border-white/[0.08]">
                        {askAnswer.citations.map((c, idx) => (
                          <p key={idx}>
                            [{formatOffsetTimestamp(c.timestampSec)}] {c.speaker}: &ldquo;{c.quote}&rdquo;
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Transcript + Attendance + Polls/Q&A */}
        <div className="space-y-6 lg:col-span-5">
          {/* Saved Transcript */}
          <section className="rounded-[22px] border border-[#E4E8F0] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12141A]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <FileText className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
                Saved Transcript ({initialTranscript.length})
              </h2>
              {initialTranscript.length > 0 && (
                <button
                  type="button"
                  onClick={exportTranscriptTxt}
                  className="text-xs font-medium text-[#B55E27] hover:underline dark:text-[#E29763]"
                >
                  Export .txt
                </button>
              )}
            </div>
            {initialTranscript.length > 0 && (
              <div className="relative mt-2.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                <Input
                  value={transcriptQuery}
                  onChange={(e) => setTranscriptQuery(e.target.value)}
                  placeholder="Search transcript..."
                  className="h-8 rounded-full pl-8 text-xs"
                />
              </div>
            )}
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto text-xs">
              {filteredTranscript.length === 0 ? (
                <p className="text-[#737987]">No transcript segments saved.</p>
              ) : (
                filteredTranscript.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-white/[0.03]"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#737987]">
                      <span className="font-semibold text-[#181B22] dark:text-[#E29763]">
                        {s.speakerName}
                      </span>
                      <span className="font-mono">
                        {formatOffsetTimestamp(s.offsetSec)}
                      </span>
                    </div>
                    <p className="mt-1">{s.text}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Attendance Report */}
          <section className="rounded-[22px] border border-[#E4E8F0] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12141A]">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Users className="h-4 w-4 text-[#B55E27] dark:text-[#E29763]" />
                Attendance ({participants.length})
              </h2>
              <button
                type="button"
                onClick={exportAttendanceCsv}
                className="text-xs font-medium text-[#B55E27] hover:underline dark:text-[#E29763]"
              >
                Export CSV
              </button>
            </div>
            <div className="mt-3 max-h-60 space-y-2 overflow-y-auto text-xs">
              {participants.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2 dark:bg-white/[0.03]"
                >
                  <div>
                    <p className="font-medium">{p.displayName}</p>
                    <p className="text-[10.5px] text-[#737987]">
                      {p.role} · {p.status}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[#737987]">
                    {p.totalDurationSec > 0
                      ? `${Math.ceil(p.totalDurationSec / 60)}m`
                      : "—"}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Poll Results & Q&A Archive */}
          {(polls.length > 0 || qaItems.length > 0) && (
            <section className="rounded-[22px] border border-[#E4E8F0] bg-white p-5 dark:border-white/[0.08] dark:bg-[#12141A]">
              <h2 className="text-sm font-semibold">Polls & Q&A Archive</h2>
              <div className="mt-3 space-y-3 text-xs">
                {polls.map((poll) => (
                  <div
                    key={poll.id}
                    className="rounded-xl bg-[#F8FAFC] p-3 dark:bg-white/[0.03]"
                  >
                    <p className="font-semibold">{poll.question}</p>
                    {poll.options.map((opt, idx) => (
                      <p key={idx} className="mt-1 flex justify-between text-[11px]">
                        <span>{opt}</span>
                        <span>{poll.counts[idx] ?? 0} votes</span>
                      </p>
                    ))}
                  </div>
                ))}
                {qaItems.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl bg-[#F8FAFC] p-3 dark:bg-white/[0.03]"
                  >
                    <p className="font-semibold">
                      Q ({q.authorName}): {q.question}
                    </p>
                    {q.answer && (
                      <p className="mt-1 text-emerald-700 dark:text-emerald-300">
                        A: {q.answer}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
