"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Hand,
  Lock,
  MessageSquare,
  MicOff,
  Phone,
  Pin,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  VideoOff,
  X,
} from "@/components/icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  MeetingBreakoutRoomDTO,
  MeetingCapabilities,
  MeetingChatMessageDTO,
  MeetingParticipantDTO,
  MeetingPollDTO,
  MeetingQaItemDTO,
  MeetingSummaryDTO,
} from "@/lib/meetings/types";

export type SidePanelTab = "people" | "chat" | "activities" | "host" | null;

export function MeetingSidePanels({
  tab,
  onClose,
  meeting,
  capabilities,
  isHost,
  myParticipantId,
  myBreakoutRoomId,
  canChat,
  participants,
  chatMessages,
  polls,
  qaItems,
  breakoutRooms,
  guestToken,
  onRefreshState,
}: {
  tab: SidePanelTab;
  onClose: () => void;
  meeting: MeetingSummaryDTO;
  capabilities: MeetingCapabilities;
  isHost: boolean;
  myParticipantId: string | null;
  myBreakoutRoomId: string | null;
  canChat: boolean;
  participants: MeetingParticipantDTO[];
  chatMessages: MeetingChatMessageDTO[];
  polls: MeetingPollDTO[];
  qaItems: MeetingQaItemDTO[];
  breakoutRooms: MeetingBreakoutRoomDTO[];
  guestToken: string | null;
  onRefreshState: () => void;
}) {
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  // Activities sub-tab
  const [actTab, setActTab] = useState<"polls" | "qa" | "breakouts">("polls");
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["Yes", "No"]);
  const [pollAnon, setPollAnon] = useState(false);
  const [qaInput, setQaInput] = useState("");
  const [qaAnswers, setQaAnswers] = useState<Record<string, string>>({});

  // Breakout creation
  const [breakoutNames, setBreakoutNames] = useState("Room 1, Room 2");
  const [breakoutTimer, setBreakoutTimer] = useState(10);
  const [breakoutAuto, setBreakoutAuto] = useState(true);
  const [announceText, setAnnounceText] = useState("");

  // Host controls: invites, broadcast, SIP
  const [inviteRole, setInviteRole] = useState<"GUEST" | "PARTICIPANT" | "VIEW_ONLY">("GUEST");
  const [inviteExpiry, setInviteExpiry] = useState(24);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [rtmpUrl, setRtmpUrl] = useState("");
  const [confirmBroadcast, setConfirmBroadcast] = useState(false);
  const [sipPhone, setSipPhone] = useState("");

  if (!tab) return null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(guestToken ? { "x-meeting-guest-token": guestToken } : {}),
  };

  const callApi = async (url: string, body: Record<string, unknown>, method = "POST") => {
    const res = await fetch(url, {
      method,
      headers,
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; data?: unknown };
    if (!res.ok) {
      toast.error(json.error || "Action failed");
      return null;
    }
    return json.data ?? true;
  };

  const waitingList = participants.filter((p) => p.status === "WAITING");
  const admittedList = participants.filter((p) => p.status === "ADMITTED");
  const handQueue = admittedList
    .filter((p) => p.handRaisedAt)
    .sort(
      (a, b) =>
        new Date(a.handRaisedAt!).getTime() - new Date(b.handRaisedAt!).getTime()
    );

  const visibleChat = chatMessages.filter(
    (m) => (m.breakoutRoomId ?? null) === (myBreakoutRoomId ?? null)
  );

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || sendingChat) return;
    setSendingChat(true);
    try {
      const ok = await callApi(`/api/meetings/${meeting.id}/chat`, {
        content: chatInput.trim(),
        breakoutRoomId: myBreakoutRoomId,
      });
      if (ok) setChatInput("");
    } finally {
      setSendingChat(false);
    }
  };

  const updateHostToggle = async (patch: Record<string, unknown>) => {
    const ok = await callApi(`/api/meetings/${meeting.id}`, patch, "PATCH");
    if (ok) {
      toast.success("Meeting setting updated");
      onRefreshState();
    }
  };

  const createInviteLink = async () => {
    const data = (await callApi(`/api/meetings/${meeting.id}/invites`, {
      role: inviteRole,
      expiresInHours: inviteExpiry,
    })) as { token?: string } | null;
    if (data?.token) {
      const url = `${window.location.origin}/meet/${meeting.code}?invite=${data.token}`;
      setCreatedInviteUrl(url);
      await navigator.clipboard.writeText(url).catch(() => {});
      toast.success("Invite link created and copied");
    }
  };

  return (
    <aside
      aria-label="Meeting side panel"
      className="flex h-full w-full flex-col border-l border-white/[0.08] bg-[#12141B] text-white md:w-[360px]"
    >
      {/* Panel Header */}
      <div className="flex h-13 shrink-0 items-center justify-between border-b border-white/[0.08] px-4 py-3">
        <h3 className="text-sm font-semibold capitalize">
          {tab === "people"
            ? `People (${admittedList.length})`
            : tab === "chat"
            ? myBreakoutRoomId
              ? "Breakout Room Chat"
              : "In-Call Messages"
            : tab === "activities"
            ? "Activities"
            : "Host Controls & Integrations"}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close side panel"
          className="rounded-full p-1 text-[#9CA3B2] hover:bg-white/[0.08] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Panel Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
        {/* ======================== PEOPLE & MODERATION ======================== */}
        {tab === "people" && (
          <div className="space-y-4">
            {isHost && waitingList.length > 0 && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3">
                <p className="mb-2 text-xs font-semibold text-amber-300">
                  Waiting room ({waitingList.length})
                </p>
                <div className="space-y-2">
                  {waitingList.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-black/30 px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">
                          {w.displayName}
                        </p>
                        <p className="text-[10.5px] text-amber-200/80">
                          {w.role}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            void callApi(
                              `/api/meetings/${meeting.id}/moderation`,
                              { action: "admit", participantId: w.id }
                            )
                          }
                          className="rounded-full bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-[#062013] hover:bg-emerald-400"
                        >
                          Admit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void callApi(
                              `/api/meetings/${meeting.id}/moderation`,
                              { action: "deny", participantId: w.id, block: false }
                            )
                          }
                          className="rounded-full bg-white/[0.10] px-2 py-1 text-[11px] hover:bg-red-500/80"
                        >
                          Deny
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {handQueue.length > 0 && (
              <div className="rounded-2xl border border-[#E29763]/30 bg-[#E29763]/10 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#F4C29D]">
                  <Hand className="h-3.5 w-3.5" />
                  Raised hands ({handQueue.length})
                </p>
                <div className="space-y-1.5">
                  {handQueue.map((h, idx) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between rounded-xl bg-black/25 px-2.5 py-1.5 text-xs"
                    >
                      <span>
                        #{idx + 1} {h.displayName}
                      </span>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() =>
                            void callApi(
                              `/api/meetings/${meeting.id}/moderation`,
                              { action: "lower-hand", participantId: h.id }
                            )
                          }
                          className="text-[11px] text-[#E29763] hover:underline"
                        >
                          Lower
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isHost && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void callApi(`/api/meetings/${meeting.id}/moderation`, {
                      action: "mute-all",
                      media: "audio",
                    })
                  }
                  className="flex-1 rounded-full border border-white/[0.12] bg-white/[0.04] py-1.5 text-xs font-medium hover:bg-white/[0.08]"
                >
                  <MicOff className="mr-1 inline h-3.5 w-3.5" />
                  Mute all
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void updateHostToggle({ isLocked: !meeting.isLocked })
                  }
                  className={cn(
                    "flex-1 rounded-full border py-1.5 text-xs font-medium",
                    meeting.isLocked
                      ? "border-amber-500/40 bg-amber-500/20 text-amber-200"
                      : "border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08]"
                  )}
                >
                  <Lock className="mr-1 inline h-3.5 w-3.5" />
                  {meeting.isLocked ? "Unlock" : "Lock room"}
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              {admittedList.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">
                        {p.displayName}
                        {p.id === myParticipantId ? " (You)" : ""}
                      </p>
                      <div className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-[#9CA3B2]">
                        <span className="rounded bg-white/[0.08] px-1.5 py-0.5">
                          {p.role}
                        </span>
                        {p.isCompanion && (
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-300">
                            Companion
                          </span>
                        )}
                      </div>
                    </div>

                    {isHost && p.id !== myParticipantId && p.role !== "HOST" && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          title="Mute microphone"
                          onClick={() =>
                            void callApi(
                              `/api/meetings/${meeting.id}/moderation`,
                              { action: "mute", participantId: p.id, media: "audio" }
                            )
                          }
                          className="rounded-full p-1.5 text-[#9CA3B2] hover:bg-white/[0.10] hover:text-white"
                        >
                          <MicOff className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Stop camera"
                          onClick={() =>
                            void callApi(
                              `/api/meetings/${meeting.id}/moderation`,
                              { action: "mute", participantId: p.id, media: "video" }
                            )
                          }
                          className="rounded-full p-1.5 text-[#9CA3B2] hover:bg-white/[0.10] hover:text-white"
                        >
                          <VideoOff className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Remove and block from rejoining"
                          onClick={() =>
                            void callApi(
                              `/api/meetings/${meeting.id}/moderation`,
                              { action: "remove", participantId: p.id, block: true }
                            )
                          }
                          className="rounded-full p-1.5 text-red-400 hover:bg-red-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isHost && p.id !== myParticipantId && p.role !== "HOST" && (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-2 text-[10.5px]">
                      <select
                        value={p.role}
                        onChange={(e) =>
                          void callApi(`/api/meetings/${meeting.id}/moderation`, {
                            action: "set-role",
                            participantId: p.id,
                            role: e.target.value,
                          })
                        }
                        className="rounded-lg border border-white/[0.12] bg-[#1A1D26] px-2 py-0.5 text-[10.5px] text-white"
                      >
                        <option value="CO_HOST">Co-host</option>
                        <option value="PARTICIPANT">Participant</option>
                        <option value="VIEW_ONLY">View-only</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          void callApi(`/api/meetings/${meeting.id}/moderation`, {
                            action: "set-permissions",
                            participantId: p.id,
                            canShareScreen: !p.canShareScreen,
                          })
                        }
                        className={cn(
                          "rounded-full px-2 py-0.5",
                          p.canShareScreen
                            ? "bg-white/[0.08] text-white/80"
                            : "bg-red-500/20 text-red-300"
                        )}
                      >
                        {p.canShareScreen ? "Can present" : "Present blocked"}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================== IN-CALL CHAT ======================== */}
        {tab === "chat" && (
          <div className="flex h-full flex-col">
            <div className="flex-1 space-y-2.5 overflow-y-auto pb-3">
              {visibleChat.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#8E95A4]">
                  <MessageSquare className="mx-auto mb-2 h-6 w-6 opacity-50" />
                  Messages in this room appear here and follow meeting retention policy.
                </div>
              ) : (
                visibleChat.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-white/[0.06] bg-white/[0.04] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#E29763]">
                        {m.senderName}
                        {m.isGuest ? " (Guest)" : ""}
                      </span>
                      <span className="text-[10px] text-[#8E95A4]">
                        {new Date(m.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-white/90">
                      {m.content}
                    </p>
                  </div>
                ))
              )}
            </div>

            {canChat ? (
              <form
                onSubmit={handleSendChat}
                className="mt-auto flex items-center gap-2 border-t border-white/[0.08] pt-3"
              >
                <Input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Send a message to everyone..."
                  className="h-9 rounded-full border-white/[0.12] bg-white/[0.05] text-xs text-white placeholder:text-[#8E95A4]"
                />
                <button
                  type="submit"
                  disabled={sendingChat || !chatInput.trim()}
                  aria-label="Send message"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E29763] text-[#1A120C] disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <p className="mt-auto rounded-xl bg-white/[0.05] p-2.5 text-center text-xs text-[#9CA3B2]">
                Chat is currently disabled for your role.
              </p>
            )}
          </div>
        )}

        {/* ======================== ACTIVITIES (POLLS, Q&A, BREAKOUTS) ======================== */}
        {tab === "activities" && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1 rounded-full bg-white/[0.05] p-1 text-xs">
              {(["polls", "qa", "breakouts"] as const).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setActTab(sub)}
                  className={cn(
                    "rounded-full py-1.5 font-semibold capitalize transition-colors",
                    actTab === sub
                      ? "bg-[#E29763] text-[#1A120C]"
                      : "text-[#9CA3B2] hover:text-white"
                  )}
                >
                  {sub === "qa" ? "Q&A" : sub}
                </button>
              ))}
            </div>

            {actTab === "polls" && (
              <div className="space-y-3">
                {isHost && (
                  <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
                    <p className="text-xs font-semibold">Create a poll</p>
                    <Input
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder="Ask a question..."
                      className="h-8 rounded-xl border-white/[0.12] bg-black/30 text-xs text-white"
                    />
                    {pollOptions.map((opt, idx) => (
                      <Input
                        key={idx}
                        value={opt}
                        onChange={(e) => {
                          const next = [...pollOptions];
                          next[idx] = e.target.value;
                          setPollOptions(next);
                        }}
                        placeholder={`Option ${idx + 1}`}
                        className="h-8 rounded-xl border-white/[0.12] bg-black/30 text-xs text-white"
                      />
                    ))}
                    <div className="flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          pollOptions.length < 6 &&
                          setPollOptions([...pollOptions, ""])
                        }
                        className="text-[#E29763] hover:underline"
                      >
                        <Plus className="mr-0.5 inline h-3 w-3" />
                        Add option
                      </button>
                      <label className="flex items-center gap-1 text-[#9CA3B2]">
                        <input
                          type="checkbox"
                          checked={pollAnon}
                          onChange={(e) => setPollAnon(e.target.checked)}
                        />
                        Anonymous
                      </label>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={async () => {
                        const cleanOpts = pollOptions
                          .map((o) => o.trim())
                          .filter(Boolean);
                        if (!pollQuestion.trim() || cleanOpts.length < 2) {
                          toast.error("Enter a question and at least 2 options");
                          return;
                        }
                        const ok = await callApi(
                          `/api/meetings/${meeting.id}/interact`,
                          {
                            action: "poll-create",
                            question: pollQuestion.trim(),
                            options: cleanOpts,
                            isAnonymous: pollAnon,
                            showResults: true,
                          }
                        );
                        if (ok) {
                          setPollQuestion("");
                          setPollOptions(["Yes", "No"]);
                        }
                      }}
                      className="h-8 w-full rounded-full bg-[#E29763] text-xs font-semibold text-[#1A120C]"
                    >
                      Launch poll
                    </Button>
                  </div>
                )}

                {polls.map((poll) => (
                  <div
                    key={poll.id}
                    className="space-y-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold">{poll.question}</p>
                      <span className="shrink-0 rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px]">
                        {poll.isClosed ? "Closed" : `${poll.totalVotes} votes`}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {poll.options.map((opt, idx) => {
                        const count = poll.counts[idx] ?? 0;
                        const pct =
                          poll.totalVotes > 0
                            ? Math.round((count / poll.totalVotes) * 100)
                            : 0;
                        const chosen = poll.myVote === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={poll.isClosed}
                            onClick={() =>
                              void callApi(`/api/meetings/${meeting.id}/interact`, {
                                action: "poll-vote",
                                pollId: poll.id,
                                optionIndex: idx,
                              })
                            }
                            className={cn(
                              "relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                              chosen
                                ? "border-[#E29763] bg-[#E29763]/15"
                                : "border-white/[0.10] bg-black/25 hover:bg-white/[0.06]"
                            )}
                          >
                            <div
                              className="pointer-events-none absolute inset-y-0 left-0 bg-[#E29763]/20 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                            <div className="relative flex items-center justify-between">
                              <span className="flex items-center gap-1.5">
                                {chosen && <Check className="h-3 w-3 text-[#E29763]" />}
                                {opt}
                              </span>
                              <span className="tabular-nums text-[11px] text-[#9CA3B2]">
                                {count} ({pct}%)
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {isHost && !poll.isClosed && (
                      <button
                        type="button"
                        onClick={() =>
                          void callApi(`/api/meetings/${meeting.id}/interact`, {
                            action: "poll-close",
                            pollId: poll.id,
                          })
                        }
                        className="text-[11px] text-[#E29763] hover:underline"
                      >
                        Close poll
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {actTab === "qa" && (
              <div className="space-y-3">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!qaInput.trim()) return;
                    const ok = await callApi(`/api/meetings/${meeting.id}/interact`, {
                      action: "qa-ask",
                      question: qaInput.trim(),
                    });
                    if (ok) setQaInput("");
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    placeholder="Ask a question..."
                    className="h-8 rounded-full border-white/[0.12] bg-black/30 text-xs text-white"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="h-8 rounded-full bg-[#E29763] px-3 text-xs text-[#1A120C]"
                  >
                    Ask
                  </Button>
                </form>

                {qaItems.map((q) => (
                  <div
                    key={q.id}
                    className={cn(
                      "space-y-1.5 rounded-2xl border p-3 text-xs",
                      q.isAnswered
                        ? "border-emerald-500/30 bg-emerald-500/10"
                        : "border-white/[0.08] bg-white/[0.03]"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10.5px] text-[#9CA3B2]">
                          {q.authorName}
                          {q.isPinned ? " · Pinned" : ""}
                        </p>
                        <p className="mt-0.5 font-medium text-white">
                          {q.question}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void callApi(`/api/meetings/${meeting.id}/interact`, {
                            action: "qa-upvote",
                            qaItemId: q.id,
                          })
                        }
                        className={cn(
                          "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                          q.myUpvoted
                            ? "border-[#E29763] bg-[#E29763]/20 text-[#F4C29D]"
                            : "border-white/[0.12] text-[#9CA3B2]"
                        )}
                      >
                        ▲ {q.upvoteCount}
                      </button>
                    </div>
                    {q.answer && (
                      <p className="rounded-xl bg-black/30 px-2.5 py-1.5 text-[11.5px] text-emerald-200">
                        Answer: {q.answer}
                      </p>
                    )}
                    {isHost && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <Input
                          value={qaAnswers[q.id] ?? ""}
                          onChange={(e) =>
                            setQaAnswers((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder="Write answer..."
                          className="h-7 rounded-lg border-white/[0.10] bg-black/30 text-[11px] text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void callApi(`/api/meetings/${meeting.id}/interact`, {
                              action: "qa-answer",
                              qaItemId: q.id,
                              answer: qaAnswers[q.id] || undefined,
                              isAnswered: true,
                            })
                          }
                          className="rounded-lg bg-emerald-500/20 px-2 py-1 text-[10.5px] font-semibold text-emerald-300"
                        >
                          Mark answered
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void callApi(`/api/meetings/${meeting.id}/interact`, {
                              action: "qa-answer",
                              qaItemId: q.id,
                              isPinned: !q.isPinned,
                            })
                          }
                          className="rounded-lg bg-white/[0.08] p-1 text-[#9CA3B2]"
                        >
                          <Pin className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {actTab === "breakouts" && (
              <div className="space-y-3">
                {myBreakoutRoomId && (
                  <div className="space-y-2 rounded-2xl border border-[#E29763]/40 bg-[#E29763]/10 p-3 text-xs">
                    <p className="font-semibold text-[#F4C29D]">
                      You are in a Breakout Room
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void callApi(`/api/meetings/${meeting.id}/interact`, {
                            action: "breakout-help",
                            breakoutRoomId: myBreakoutRoomId,
                          })
                        }
                        className="h-7 flex-1 rounded-full border-white/[0.15] bg-white/[0.06] text-[11px] text-white hover:border-white/[0.25] hover:bg-white/[0.12] hover:text-white dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:border-white/[0.25] dark:hover:bg-white/[0.12]"
                      >
                        Ask host for help
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          void callApi(`/api/meetings/${meeting.id}/interact`, {
                            action: "breakout-assign",
                            participantId: myParticipantId,
                            breakoutRoomId: null,
                          })
                        }
                        className="h-7 flex-1 rounded-full bg-[#E29763] text-[11px] text-[#1A120C]"
                      >
                        Return to main
                      </Button>
                    </div>
                  </div>
                )}

                {isHost && (
                  <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
                    <p className="text-xs font-semibold">Open breakout rooms</p>
                    <Input
                      value={breakoutNames}
                      onChange={(e) => setBreakoutNames(e.target.value)}
                      placeholder="Design, Backend, QA"
                      className="h-8 rounded-xl border-white/[0.12] bg-black/30 text-xs text-white"
                    />
                    <div className="flex items-center justify-between text-[11px]">
                      <label className="flex items-center gap-1">
                        Timer (min):
                        <input
                          type="number"
                          min={1}
                          max={120}
                          value={breakoutTimer}
                          onChange={(e) => setBreakoutTimer(Number(e.target.value))}
                          className="w-14 rounded bg-black/40 px-1.5 py-0.5 text-white"
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[#9CA3B2]">
                        <input
                          type="checkbox"
                          checked={breakoutAuto}
                          onChange={(e) => setBreakoutAuto(e.target.checked)}
                        />
                        Auto-assign
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          const names = breakoutNames
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean);
                          if (!names.length) return;
                          void callApi(`/api/meetings/${meeting.id}/interact`, {
                            action: "breakout-create",
                            names,
                            durationMin: breakoutTimer,
                            autoAssign: breakoutAuto,
                          });
                        }}
                        className="h-8 flex-1 rounded-full bg-[#E29763] text-xs font-semibold text-[#1A120C]"
                      >
                        Create rooms
                      </Button>
                      {breakoutRooms.some((r) => r.isOpen) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void callApi(`/api/meetings/${meeting.id}/interact`, {
                              action: "breakout-close-all",
                            })
                          }
                          className="h-8 rounded-full border-red-500/40 bg-red-500/10 text-xs text-red-300 hover:border-red-400/50 hover:bg-red-500/20 hover:text-red-200 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300 dark:hover:border-red-400/50 dark:hover:bg-red-500/20"
                        >
                          Close all
                        </Button>
                      )}
                    </div>

                    {breakoutRooms.some((r) => r.isOpen) && (
                      <div className="flex gap-1.5 pt-2">
                        <Input
                          value={announceText}
                          onChange={(e) => setAnnounceText(e.target.value)}
                          placeholder="Broadcast announcement..."
                          className="h-7 rounded-lg border-white/[0.12] bg-black/30 text-[11px] text-white"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!announceText.trim()) return;
                            const ok = await callApi(
                              `/api/meetings/${meeting.id}/interact`,
                              {
                                action: "breakout-announce",
                                message: announceText.trim(),
                              }
                            );
                            if (ok) setAnnounceText("");
                          }}
                          className="rounded-lg bg-white/[0.10] px-2.5 text-[11px] font-medium"
                        >
                          Send
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {breakoutRooms
                  .filter((r) => r.isOpen)
                  .map((r) => (
                    <div
                      key={r.id}
                      className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{r.name}</span>
                        <span className="text-[11px] text-[#9CA3B2]">
                          {r.participantIds.length} assigned
                        </span>
                      </div>
                      {r.helpRequestedAt && (
                        <p className="mt-1 text-[11px] text-amber-300">
                          Help requested by participants
                        </p>
                      )}
                      {isHost && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void callApi(`/api/meetings/${meeting.id}/interact`, {
                                action: "breakout-assign",
                                participantId: myParticipantId,
                                breakoutRoomId:
                                  myBreakoutRoomId === r.id ? null : r.id,
                              })
                            }
                            className="rounded-full bg-[#E29763]/20 px-2.5 py-0.5 text-[11px] text-[#F4C29D]"
                          >
                            {myBreakoutRoomId === r.id ? "Leave room" : "Join room"}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* ======================== HOST CONTROLS & INTEGRATIONS ======================== */}
        {tab === "host" && isHost && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
              <p className="flex items-center gap-1.5 font-semibold text-[#F4C29D]">
                <ShieldCheck className="h-4 w-4" />
                Live Room Permissions (Server Enforced)
              </p>
              {(
                [
                  ["waitingRoomEnabled", "Waiting room for new guests"],
                  ["isLocked", "Lock meeting (block new joiners)"],
                  ["allowMic", "Allow participants to unmute"],
                  ["allowCamera", "Allow participants to turn on video"],
                  ["allowScreenShare", "Allow participants to present"],
                  ["allowChat", "Allow in-meeting chat"],
                  ["allowGuestChat", "Allow guests to chat"],
                  ["allowReactions", "Allow emoji reactions"],
                  ["allowPolls", "Allow poll voting"],
                  ["allowQa", "Allow Q&A submissions"],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex items-center justify-between py-0.5 text-[#D5DAE4]"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(meeting[field])}
                    onChange={(e) =>
                      void updateHostToggle({ [field]: e.target.checked })
                    }
                  />
                </label>
              ))}
            </div>

            {/* Expiring Invite Generator */}
            <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
              <p className="flex items-center gap-1.5 font-semibold">
                <Users className="h-3.5 w-3.5 text-[#E29763]" />
                Expiring Invite Link
              </p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(
                      e.target.value as "GUEST" | "PARTICIPANT" | "VIEW_ONLY"
                    )
                  }
                  className="h-8 rounded-lg border border-white/[0.12] bg-black/30 px-2 text-xs text-white"
                >
                  <option value="GUEST">Guest</option>
                  <option value="PARTICIPANT">Participant</option>
                  <option value="VIEW_ONLY">View-only event</option>
                </select>
                <select
                  value={inviteExpiry}
                  onChange={(e) => setInviteExpiry(Number(e.target.value))}
                  className="h-8 rounded-lg border border-white/[0.12] bg-black/30 px-2 text-xs text-white"
                >
                  <option value={1}>Expires in 1h</option>
                  <option value={24}>Expires in 24h</option>
                  <option value={168}>Expires in 7d</option>
                </select>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => void createInviteLink()}
                className="h-8 w-full rounded-full bg-[#E29763] text-xs font-semibold text-[#1A120C]"
              >
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                Generate & copy invite link
              </Button>
              {createdInviteUrl && (
                <p className="break-all rounded-lg bg-black/40 p-2 font-mono text-[10px] text-[#9CA3B2]">
                  {createdInviteUrl}
                </p>
              )}
            </div>

            {/* RTMP / YouTube Public Broadcast */}
            <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
              <p className="font-semibold">Public RTMP / YouTube Stream</p>
              {meeting.encryptionMode === "E2EE" ? (
                <p className="text-[11px] text-amber-300">
                  Unavailable in End-to-End Encrypted rooms.
                </p>
              ) : !capabilities.rtmpBroadcastConfigured ? (
                <p className="text-[11px] text-[#9CA3B2]">
                  Configure LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and LIVEKIT_EGRESS_ENABLED=true to enable public RTMP streaming.
                </p>
              ) : (
                <>
                  <Input
                    value={rtmpUrl}
                    onChange={(e) => setRtmpUrl(e.target.value)}
                    placeholder="rtmps://a.rtmp.youtube.com/live2/..."
                    className="h-8 rounded-lg border-white/[0.12] bg-black/30 text-xs text-white"
                  />
                  <label className="flex items-center gap-1.5 text-[11px] text-amber-200">
                    <input
                      type="checkbox"
                      checked={confirmBroadcast}
                      onChange={(e) => setConfirmBroadcast(e.target.checked)}
                    />
                    I confirm this meeting will be broadcast publicly
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!confirmBroadcast || !rtmpUrl.trim()}
                    onClick={() =>
                      void callApi(`/api/meetings/${meeting.id}/integrations`, {
                        action: "broadcast-start",
                        rtmpUrl: rtmpUrl.trim(),
                        confirmedPublicBroadcast: true,
                      })
                    }
                    className="h-8 w-full rounded-full bg-red-600 text-xs font-semibold text-white"
                  >
                    Start public stream
                  </Button>
                </>
              )}
            </div>

            {/* SIP / PSTN Phone Dial-out */}
            <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
              <p className="flex items-center gap-1.5 font-semibold">
                <Phone className="h-3.5 w-3.5 text-[#E29763]" />
                Phone Dial-Out (SIP / PSTN)
              </p>
              {meeting.encryptionMode === "E2EE" ? (
                <p className="text-[11px] text-amber-300">
                  Unavailable in End-to-End Encrypted rooms.
                </p>
              ) : !capabilities.sipDialInConfigured ? (
                <p className="text-[11px] text-[#9CA3B2]">
                  Requires LiveKit SIP Trunk (LIVEKIT_SIP_TRUNK_ID). Not configured in this environment.
                </p>
              ) : (
                <div className="flex gap-2">
                  <Input
                    value={sipPhone}
                    onChange={(e) => setSipPhone(e.target.value)}
                    placeholder="+14155550199"
                    className="h-8 rounded-lg border-white/[0.12] bg-black/30 text-xs text-white"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      void callApi(`/api/meetings/${meeting.id}/integrations`, {
                        action: "sip-dial",
                        phoneNumber: sipPhone.trim(),
                      })
                    }
                    className="h-8 rounded-full bg-[#E29763] text-xs text-[#1A120C]"
                  >
                    Dial
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
