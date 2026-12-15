"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Loader2,
  Lock,
  ShieldAlert,
  Video,
} from "@/components/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  MeetingPreJoin,
  type PreJoinJoinOptions,
} from "@/components/meetings/meeting-prejoin";
import { MeetingLiveRoom } from "@/components/meetings/meeting-live-room";
import type { IceServerConfig } from "@/lib/chat/types";
import type {
  LivePeerDTO,
  MeetingBreakoutRoomDTO,
  MeetingCapabilities,
  MeetingChatMessageDTO,
  MeetingParticipantDTO,
  MeetingPollDTO,
  MeetingQaItemDTO,
  MeetingRealtimeEvent,
  MeetingSummaryDTO,
} from "@/lib/meetings/types";

interface MeetingBootstrapResponse {
  meeting: MeetingSummaryDTO;
  capabilities: MeetingCapabilities;
  captureState: {
    recordingActive: boolean;
    recordingId: string | null;
    transcribingActive: boolean;
  };
  actor: {
    kind: "user" | "guest" | "anonymous";
    userId: string | null;
    displayName: string | null;
    role: string;
    status: string | null;
    participantId: string | null;
    isHost: boolean;
    canReadArtifacts: boolean;
    hasValidInvite: boolean;
  };
  livePeers: LivePeerDTO[];
  participants: MeetingParticipantDTO[];
  breakoutRooms: MeetingBreakoutRoomDTO[];
  polls: MeetingPollDTO[];
  qaItems: MeetingQaItemDTO[];
  chatMessages: MeetingChatMessageDTO[];
}

export function MeetingRoomExperience({
  code,
  inviteToken,
}: {
  code: string;
  inviteToken?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    message: string;
    requiresAuth?: boolean;
  } | null>(null);
  const [bootstrap, setBootstrap] = useState<MeetingBootstrapResponse | null>(
    null
  );
  const [phase, setPhase] = useState<
    "prejoin" | "waiting" | "live" | "ended" | "denied"
  >("prejoin");
  const [joining, setJoining] = useState(false);

  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [myParticipant, setMyParticipant] =
    useState<MeetingParticipantDTO | null>(null);
  const [existingPeers, setExistingPeers] = useState<LivePeerDTO[]>([]);
  const [iceServers, setIceServers] = useState<IceServerConfig[]>([
    { urls: "stun:stun.l.google.com:19302" },
  ]);
  const [captureState, setCaptureState] = useState({
    recordingActive: false,
    recordingId: null as string | null,
    transcribingActive: false,
  });
  const [joinOptions, setJoinOptions] = useState<PreJoinJoinOptions | null>(
    null
  );

  const peerId = useMemo(
    () =>
      `p:${
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID().slice(0, 12)
          : Math.random().toString(36).slice(2, 12)
      }`,
    []
  );

  const joinOptsRef = useRef<PreJoinJoinOptions | null>(null);
  joinOptsRef.current = joinOptions;

  const loadMeeting = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    try {
      const qs = inviteToken
        ? `?invite=${encodeURIComponent(inviteToken)}`
        : "";
      const res = await fetch(`/api/meetings/${encodeURIComponent(code)}${qs}`, {
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: MeetingBootstrapResponse;
        error?: string;
        requiresAuth?: boolean;
      };
      if (!res.ok || !json.data) {
        setErrorState({
          message: json.error || "Unable to access this meeting.",
          requiresAuth: json.requiresAuth,
        });
        return;
      }
      setBootstrap(json.data);
      setCaptureState(json.data.captureState);
      if (
        json.data.meeting.status === "ENDED" ||
        json.data.meeting.status === "CANCELLED"
      ) {
        setPhase("ended");
      }
    } catch {
      setErrorState({ message: "Network error loading meeting." });
    } finally {
      setLoading(false);
    }
  }, [code, inviteToken]);

  useEffect(() => {
    void loadMeeting();
  }, [loadMeeting]);

  const executeJoin = useCallback(
    async (opts: PreJoinJoinOptions, tokenOverride?: string | null) => {
      if (!bootstrap) return;
      setJoining(true);
      setJoinOptions(opts);
      const effectiveGuest = tokenOverride ?? guestToken;
      try {
        const res = await fetch(`/api/meetings/${bootstrap.meeting.id}/join`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(effectiveGuest
              ? { "x-meeting-guest-token": effectiveGuest }
              : {}),
          },
          body: JSON.stringify({
            peerId,
            displayName: opts.displayName,
            inviteToken,
            isCompanion: opts.isCompanion,
            handoff: opts.handoff,
            micOn: opts.micOn,
            camOn: opts.camOn,
          }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          error?: string;
          data?: {
            status: "WAITING" | "ADMITTED";
            participant: MeetingParticipantDTO;
            existingPeers?: LivePeerDTO[];
            iceServers?: IceServerConfig[];
            captureState?: {
              recordingActive: boolean;
              recordingId: string | null;
              transcribingActive: boolean;
            };
            guestToken?: string | null;
          };
        };

        if (!res.ok || !json.data) {
          toast.error(json.error || "Could not join meeting");
          return;
        }

        if (json.data.guestToken) {
          setGuestToken(json.data.guestToken);
        }
        setMyParticipant(json.data.participant);

        if (json.data.status === "WAITING") {
          setPhase("waiting");
          return;
        }

        // Admitted! Reload full room state so chat/polls/Q&A/participants are hydrated
        setExistingPeers(json.data.existingPeers ?? []);
        if (json.data.iceServers?.length) setIceServers(json.data.iceServers);
        if (json.data.captureState) setCaptureState(json.data.captureState);

        const refreshed = await fetch(
          `/api/meetings/${bootstrap.meeting.id}${
            inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : ""
          }`,
          {
            headers:
              json.data.guestToken || effectiveGuest
                ? {
                    "x-meeting-guest-token":
                      json.data.guestToken || effectiveGuest || "",
                  }
                : undefined,
            cache: "no-store",
          }
        );
        if (refreshed.ok) {
          const rj = (await refreshed.json()) as {
            data?: MeetingBootstrapResponse;
          };
          if (rj.data) setBootstrap(rj.data);
        }
        setPhase("live");
      } catch {
        toast.error("Network error joining meeting");
      } finally {
        setJoining(false);
      }
    },
    [bootstrap, guestToken, inviteToken, peerId]
  );

  // Waiting room SSE listener: automatically transitions to LIVE as soon as host admits!
  useEffect(() => {
    if (phase !== "waiting" || !bootstrap || !myParticipant) return;
    const qs = new URLSearchParams({ peerId });
    if (guestToken) qs.set("guestToken", guestToken);
    const es = new EventSource(
      `/api/meetings/${bootstrap.meeting.id}/stream?${qs.toString()}`
    );

    es.addEventListener("meeting", (e) => {
      try {
        const ev = JSON.parse((e as MessageEvent).data) as MeetingRealtimeEvent;
        if (
          ev.kind === "participant-updated" &&
          ev.participant.id === myParticipant.id &&
          ev.participant.status === "ADMITTED"
        ) {
          toast.success("The host admitted you to the meeting!");
          if (joinOptsRef.current) {
            void executeJoin(joinOptsRef.current, guestToken);
          }
        } else if (
          ev.kind === "participant-removed" &&
          ev.participantId === myParticipant.id
        ) {
          setPhase("denied");
        } else if (ev.kind === "meeting-ended") {
          setPhase("ended");
        }
      } catch {
        // ignore
      }
    });

    return () => es.close();
  }, [bootstrap, executeJoin, guestToken, myParticipant, peerId, phase]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0C10] text-white">
        <div className="flex items-center gap-2.5 text-sm text-[#9CA3B2]">
          <Loader2 className="h-5 w-5 animate-spin text-[#E29763]" />
          Loading Taskquay Meeting…
        </div>
      </div>
    );
  }

  if (errorState || !bootstrap) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0C10] px-4 text-white">
        <div className="w-full max-w-md rounded-[24px] border border-white/[0.10] bg-[#14161D] p-6 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-400" />
          <h1 className="mt-3 text-lg font-semibold">Cannot join meeting</h1>
          <p className="mt-1.5 text-xs text-[#9CA3B2]">
            {errorState?.message || "This meeting link is invalid or restricted."}
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            {errorState?.requiresAuth && (
              <Link href={`/login?callbackUrl=${encodeURIComponent(`/meet/${code}`)}`}>
                <Button className="rounded-full bg-[#E29763] text-[#1A120C] hover:bg-[#EEAB7A]">
                  <Lock className="mr-1.5 h-3.5 w-3.5" />
                  Sign in to Taskquay
                </Button>
              </Link>
            )}
            <Link href="/meetings">
              <Button
                variant="outline"
                className="rounded-full border-white/[0.15] bg-white/[0.06] text-white hover:border-white/[0.25] hover:bg-white/[0.12] hover:text-white dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:border-white/[0.25] dark:hover:bg-white/[0.12]"
              >
                Back to Meetings
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "waiting") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0C10] px-4 text-white">
        <div className="w-full max-w-md rounded-[24px] border border-white/[0.10] bg-[#14161D] p-7 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
            <Clock className="h-7 w-7 animate-pulse" />
          </div>
          <h1 className="mt-4 text-lg font-semibold">
            Waiting for the host to let you in
          </h1>
          <p className="mt-1.5 text-xs text-[#9CA3B2]">
            You knocked on <strong>{bootstrap.meeting.title}</strong> as{" "}
            <strong>{myParticipant?.displayName}</strong>. You will enter automatically once admitted.
          </p>
          <div className="mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPhase("prejoin")}
              className="rounded-full border-white/[0.15] bg-white/[0.06] text-xs text-white hover:border-white/[0.25] hover:bg-white/[0.12] hover:text-white dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:border-white/[0.25] dark:hover:bg-white/[0.12]"
            >
              Cancel & return to lobby
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "denied") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0C10] px-4 text-white">
        <div className="w-full max-w-md rounded-[24px] border border-white/[0.10] bg-[#14161D] p-7 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-400" />
          <h1 className="mt-3 text-lg font-semibold">Entry declined</h1>
          <p className="mt-1.5 text-xs text-[#9CA3B2]">
            The host did not admit you to this meeting.
          </p>
          <div className="mt-5">
            <Link href="/meetings">
              <Button
                variant="outline"
                className="rounded-full border-white/[0.15] bg-white/[0.06] text-white hover:border-white/[0.25] hover:bg-white/[0.12] hover:text-white dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:border-white/[0.25] dark:hover:bg-white/[0.12]"
              >
                Leave
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "ended") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0C10] px-4 text-white">
        <div className="w-full max-w-md rounded-[24px] border border-white/[0.10] bg-[#14161D] p-7 text-center">
          <Video className="mx-auto h-10 w-10 text-[#E29763]" />
          <h1 className="mt-3 text-lg font-semibold">You left the meeting</h1>
          <p className="mt-1.5 text-xs text-[#9CA3B2]">
            {bootstrap.meeting.title} ({bootstrap.meeting.code})
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {bootstrap.actor.canReadArtifacts && (
              <Button
                type="button"
                onClick={() => router.push(`/meetings/${bootstrap.meeting.id}`)}
                className="rounded-full bg-[#E29763] text-[#1A120C] hover:bg-[#EEAB7A]"
              >
                View Summary & Artifacts
              </Button>
            )}
            {bootstrap.meeting.status !== "ENDED" &&
              bootstrap.meeting.status !== "CANCELLED" && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPhase("prejoin")}
                  className="rounded-full border-white/[0.15] bg-white/[0.06] text-white hover:border-white/[0.25] hover:bg-white/[0.12] hover:text-white dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:border-white/[0.25] dark:hover:bg-white/[0.12]"
                >
                  Rejoin
                </Button>
              )}
            <Link href="/meetings">
              <Button
                variant="outline"
                className="rounded-full border-white/[0.15] bg-white/[0.06] text-white hover:border-white/[0.25] hover:bg-white/[0.12] hover:text-white dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:border-white/[0.25] dark:hover:bg-white/[0.12]"
              >
                All Meetings
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "live" && myParticipant && joinOptions) {
    return (
      <MeetingLiveRoom
        meeting={bootstrap.meeting}
        capabilities={bootstrap.capabilities}
        peerId={peerId}
        myParticipant={myParticipant}
        initialPeers={existingPeers}
        initialParticipants={bootstrap.participants}
        initialChat={bootstrap.chatMessages}
        initialPolls={bootstrap.polls}
        initialQa={bootstrap.qaItems}
        initialBreakouts={bootstrap.breakoutRooms}
        initialCaptureState={captureState}
        iceServers={iceServers}
        joinOptions={joinOptions}
        guestToken={guestToken}
        isHost={bootstrap.actor.isHost}
        onLeft={(endedForAll) => {
          if (endedForAll) {
            setBootstrap((prev) =>
              prev
                ? {
                    ...prev,
                    meeting: { ...prev.meeting, status: "ENDED" },
                  }
                : prev
            );
          }
          setPhase("ended");
        }}
      />
    );
  }

  return (
    <MeetingPreJoin
      meeting={bootstrap.meeting}
      capabilities={bootstrap.capabilities}
      initialDisplayName={bootstrap.actor.displayName || ""}
      isGuest={bootstrap.actor.kind !== "user"}
      joining={joining}
      onJoin={(opts) => void executeJoin(opts)}
    />
  );
}
