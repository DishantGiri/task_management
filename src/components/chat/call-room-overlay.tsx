"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Hand,
  LayoutGrid,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneHangUp,
  Pin,
  PinOff,
  ScreenShare,
  ScreenShareOff,
  Users,
  Video,
  VideoOff,
  X,
} from "@/components/icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/avatar";
import {
  playCallEndedChime,
  playCallJoinedChime,
  playHandRaisedChime,
  startOutgoingCallTone,
  stopIncomingCallRingtone,
  stopOutgoingCallTone,
} from "@/lib/notifications/call-sounds";
import type {
  CallParticipantDTO,
  CallSignalType,
  ChatStreamEvent,
  ChatUser,
  IceServerConfig,
} from "@/lib/chat/types";

export interface ActiveCallSession {
  roomId: string;
  conversationId: string;
  meetingId?: string | null;
  title: string;
  initialVideo: boolean;
}

interface RemotePeerState {
  peer: CallParticipantDTO;
  stream: MediaStream | null;
  connectionState: RTCPeerConnectionState;
}

interface PeerRuntime {
  pc: RTCPeerConnection;
  isInitiator: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingIce: RTCIceCandidateInit[];
  remoteStream: MediaStream;
  audioSender: RTCRtpSender | null;
  videoSender: RTCRtpSender | null;
  signalQueue: Promise<void>;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

interface TileItem {
  id: string;
  name: string;
  avatarUrl: string | null;
  seed: string;
  stream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  handRaised: boolean;
  isLocal: boolean;
  connectionState?: RTCPeerConnectionState;
}

async function applyVideoSenderQuality(
  sender: RTCRtpSender | null,
  isScreen: boolean
) {
  if (!sender) return;
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    if (isScreen) {
      params.degradationPreference = "maintain-resolution";
      params.encodings[0].maxBitrate = 2_500_000;
      params.encodings[0].maxFramerate = 30;
    } else {
      params.degradationPreference = "balanced";
      params.encodings[0].maxBitrate = 1_200_000;
      params.encodings[0].maxFramerate = 30;
    }
    await sender.setParameters(params);
  } catch {
    // ignore unsupported RTCRtpEncodingParameters on older browsers
  }
}

function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function ParticipantVideoTile({
  tile,
  pinned = false,
  compact = false,
  inFilmstrip = false,
  className,
  onTogglePin,
}: {
  tile: TileItem;
  pinned?: boolean;
  compact?: boolean;
  inFilmstrip?: boolean;
  className?: string;
  onTogglePin?: () => void;
}) {
  const tileRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const hasLiveVideo = Boolean(
    tile.stream &&
      (tile.camOn || tile.screenOn) &&
      tile.stream
        .getVideoTracks()
        .some((t) => t.readyState === "live" && t.enabled)
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== tile.stream) {
      el.srcObject = tile.stream;
    }
    if (tile.stream) {
      el.play().catch(() => {});
    }
  }, [tile.stream, hasLiveVideo, tile.screenOn, tile.camOn]);

  // Separate hidden audio element for remote peers so audio continues when camera is off
  useEffect(() => {
    if (tile.isLocal) return;
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== tile.stream) {
      el.srcObject = tile.stream;
    }
    if (tile.stream) {
      el.play().catch(() => {});
    }
  }, [tile.isLocal, tile.stream]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === tileRef.current);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      const el = tileRef.current;
      if (!el) return;
      try {
        if (document.fullscreenElement === el) {
          await document.exitFullscreen();
        } else {
          await el.requestFullscreen();
        }
      } catch {
        toast.info("Fullscreen is not available in this browser.");
      }
    },
    []
  );

  const showConnecting =
    !tile.isLocal &&
    (tile.connectionState === "new" || tile.connectionState === "connecting");

  return (
    <div
      ref={tileRef}
      onDoubleClick={onTogglePin}
      onClick={inFilmstrip ? onTogglePin : undefined}
      className={cn(
        "group relative flex h-full w-full items-center justify-center overflow-hidden border bg-[#16181F] transition-all",
        isFullscreen ? "rounded-none border-0 bg-black" : "rounded-2xl",
        pinned && !isFullscreen
          ? "border-white/[0.14]"
          : "border-white/[0.08]",
        inFilmstrip && "cursor-pointer hover:border-[#E29763]/60",
        className
      )}
    >
      {!tile.isLocal && (
        <audio
          ref={audioRef}
          autoPlay
          playsInline
          onLoadedMetadata={(e) => {
            void e.currentTarget.play().catch(() => {});
          }}
          className="hidden"
        />
      )}

      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedMetadata={(e) => {
          void e.currentTarget.play().catch(() => {});
        }}
        className={cn(
          "h-full w-full transition-opacity duration-200",
          tile.screenOn || isFullscreen
            ? "bg-black object-contain"
            : "object-cover",
          tile.isLocal && !tile.screenOn && "-scale-x-100",
          hasLiveVideo
            ? "opacity-100"
            : "pointer-events-none absolute inset-0 opacity-0"
        )}
      />

      {!hasLiveVideo && (
        <div
          className={cn(
            "flex flex-col items-center justify-center text-center",
            compact ? "gap-1.5 p-2" : "gap-3 p-6"
          )}
        >
          <div className="relative">
            {!compact && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 rounded-full bg-[#E29763]/[0.10] blur-xl"
              />
            )}
            <UserAvatar
              name={tile.name}
              avatarUrl={tile.avatarUrl}
              seed={tile.seed}
              size={compact ? "md" : "lg"}
              className={cn(
                "relative ring-2 ring-white/[0.10]",
                compact ? "h-12 w-12 text-sm" : "h-20 w-20 text-xl"
              )}
            />
          </div>
          {showConnecting && (
            <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] font-medium text-[#9CA3B2]">
              Connecting…
            </span>
          )}
        </div>
      )}

      {/* Top-Left Hand Raised Pill */}
      {tile.handRaised && (
        <span
          className={cn(
            "absolute inline-flex items-center gap-1 rounded-full bg-amber-400 font-semibold text-[#1A120C] shadow-md",
            compact
              ? "left-2 top-2 px-1.5 py-0.5 text-[10px]"
              : "left-3 top-3 px-2.5 py-1 text-[11px]"
          )}
        >
          <Hand className={compact ? "h-2.5 w-2.5" : "h-3 w-3"} />
          {compact ? "Hand" : "Hand raised"}
        </span>
      )}

      {/* Google Meet-style floating hover toolbar (Pin / Fullscreen) */}
      {!compact && (
        <div
          className={cn(
            "absolute right-3 top-3 flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-black/65 p-1 backdrop-blur-md transition-opacity duration-150",
            isFullscreen || pinned
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
          )}
        >
          {onTogglePin && !isFullscreen && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin();
              }}
              title={pinned ? "Unpin from main stage" : "Pin to main stage"}
              aria-label={
                pinned ? "Unpin from main stage" : "Pin to main stage"
              }
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full transition-colors",
                pinned
                  ? "bg-[#E29763] text-[#1A120C] hover:bg-[#EEAB7A]"
                  : "text-white/90 hover:bg-white/[0.14] hover:text-white"
              )}
            >
              {pinned ? (
                <PinOff className="h-3.5 w-3.5" />
              ) : (
                <Pin className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => void toggleFullscreen(e)}
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      )}

      {/* Compact filmstrip hover pin/fullscreen hint */}
      {compact && inFilmstrip && (
        <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/65 p-0.5 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={(e) => void toggleFullscreen(e)}
            title="Fullscreen"
            aria-label="Fullscreen"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/90 hover:bg-white/[0.16]"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Bottom Name & Media Status Pill */}
      <div
        className={cn(
          "pointer-events-none absolute flex items-center justify-between gap-2",
          compact ? "bottom-2 left-2 right-2" : "bottom-3 left-3 right-3"
        )}
      >
        <div
          className={cn(
            "inline-flex min-w-0 max-w-[82%] items-center gap-1.5 rounded-full bg-black/60 font-medium text-white backdrop-blur-md",
            compact ? "px-2 py-0.5 text-[11px]" : "px-3 py-1 text-xs"
          )}
        >
          {pinned && !compact && (
            <Pin className="h-3 w-3 shrink-0 text-[#E29763]" />
          )}
          <span className="truncate">
            {tile.name}
            {tile.isLocal ? " (You)" : ""}
          </span>
          {tile.screenOn && (
            <span className="shrink-0 rounded-full bg-[#E29763]/25 px-1.5 py-0.5 text-[10px] font-semibold text-[#F4C29D]">
              Presenting
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!tile.micOn && (
            <span
              title="Microphone muted"
              className={cn(
                "flex items-center justify-center rounded-full bg-red-500/85 text-white shadow-sm",
                compact ? "h-5 w-5" : "h-7 w-7"
              )}
            >
              <MicOff className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
            </span>
          )}
          {!tile.camOn && !tile.screenOn && !compact && (
            <span
              title="Camera off"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-[#A0A7B4] backdrop-blur-md"
            >
              <VideoOff className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function CallRoomOverlay({
  session,
  me,
  subscribeCallEvents,
  onEnded,
}: {
  session: ActiveCallSession;
  me: ChatUser;
  subscribeCallEvents: (
    handler: (ev: ChatStreamEvent) => void
  ) => () => void;
  onEnded: () => void;
}) {
  const peerId = useMemo(
    () =>
      `${me.id}:${
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID().slice(0, 8)
          : Math.random().toString(36).slice(2, 10)
      }`,
    [me.id]
  );

  const [minimized, setMinimized] = useState(false);
  const [showPeople, setShowPeople] = useState(false);
  const [joining, setJoining] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(session.initialVideo);
  const [screenOn, setScreenOn] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [localDisplayStream, setLocalDisplayStream] =
    useState<MediaStream | null>(null);
  const [remotePeers, setRemotePeers] = useState<
    Record<string, RemotePeerState>
  >({});

  // Google Meet spotlight / pin state:
  // - pinnedId === null: auto-spotlight anyone presenting, otherwise balanced grid
  // - pinnedId === "grid": user explicitly forced Grid View even while presenting
  // - pinnedId === "local" | <peerId>: user explicitly pinned that tile to Main Stage
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  const iceServersRef = useRef<IceServerConfig[]>([
    { urls: "stun:stun.l.google.com:19302" },
  ]);
  const peersRef = useRef<Map<string, PeerRuntime>>(new Map());
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const activeVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const activeAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const leftRef = useRef(false);
  const joinedRef = useRef(false);
  const earlyEventsRef = useRef<ChatStreamEvent[]>([]);

  const postCallAction = useCallback(async (payload: Record<string, unknown>) => {
    try {
      const res = await fetch("/api/chat/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return null;
      return await res.json().catch(() => ({}));
    } catch {
      return null;
    }
  }, []);

  const sendSignal = useCallback(
    (toPeerId: string, signalType: CallSignalType, payload: unknown) => {
      void postCallAction({
        action: "signal",
        roomId: session.roomId,
        fromPeerId: peerId,
        toPeerId,
        signalType,
        payload,
      });
    },
    [peerId, postCallAction, session.roomId]
  );

  const closePeer = useCallback((remotePeerId: string) => {
    const rt = peersRef.current.get(remotePeerId);
    if (rt) {
      if (rt.disconnectTimer) clearTimeout(rt.disconnectTimer);
      rt.pc.onnegotiationneeded = null;
      rt.pc.onicecandidate = null;
      rt.pc.ontrack = null;
      rt.pc.onconnectionstatechange = null;
      rt.pc.close();
      peersRef.current.delete(remotePeerId);
    }
    setRemotePeers((prev) => {
      if (!prev[remotePeerId]) return prev;
      const next = { ...prev };
      delete next[remotePeerId];
      return next;
    });
    setPinnedId((prev) => (prev === remotePeerId ? null : prev));
  }, []);

  const ensurePeerConnection = useCallback(
    (remotePeer: CallParticipantDTO): PeerRuntime => {
      const existing = peersRef.current.get(remotePeer.peerId);
      if (existing) {
        setRemotePeers((prev) => ({
          ...prev,
          [remotePeer.peerId]: {
            peer: remotePeer,
            stream: prev[remotePeer.peerId]?.stream ?? existing.remoteStream,
            connectionState: existing.pc.connectionState,
          },
        }));
        return existing;
      }

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current,
      });

      // Deterministic offerer/answerer role eliminates dual-offer SDP glare & mismatched transceivers!
      const isInitiator = peerId > remotePeer.peerId;
      const remoteStream = new MediaStream();
      const rt: PeerRuntime = {
        pc,
        isInitiator,
        makingOffer: false,
        ignoreOffer: false,
        pendingIce: [],
        remoteStream,
        audioSender: null,
        videoSender: null,
        signalQueue: Promise.resolve(),
        disconnectTimer: null,
      };
      peersRef.current.set(remotePeer.peerId, rt);

      setRemotePeers((prev) => ({
        ...prev,
        [remotePeer.peerId]: {
          peer: remotePeer,
          stream: remoteStream,
          connectionState: pc.connectionState,
        },
      }));

      const publishRemoteStream = () => {
        const cloned = new MediaStream(rt.remoteStream.getTracks());
        rt.remoteStream = cloned;
        setRemotePeers((prev) => {
          const cur = prev[remotePeer.peerId];
          if (!cur) return prev;
          return {
            ...prev,
            [remotePeer.peerId]: {
              ...cur,
              stream: cloned,
            },
          };
        });
      };

      pc.ontrack = (event) => {
        const tracksToAdd =
          event.streams[0]?.getTracks().length
            ? event.streams[0].getTracks()
            : [event.track];
        for (const track of tracksToAdd) {
          // Deduplicate: replace any stale track of the same kind so <video> always shows the live track
          for (const existing of rt.remoteStream.getTracks()) {
            if (existing.kind === track.kind && existing.id !== track.id) {
              rt.remoteStream.removeTrack(existing);
            }
          }
          if (!rt.remoteStream.getTrackById(track.id)) {
            rt.remoteStream.addTrack(track);
          }
          track.onunmute = () => {
            publishRemoteStream();
          };
        }
        publishRemoteStream();
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal(remotePeer.peerId, "ice", event.candidate.toJSON());
        }
      };

      pc.onconnectionstatechange = () => {
        setRemotePeers((prev) => {
          const cur = prev[remotePeer.peerId];
          if (!cur) return prev;
          return {
            ...prev,
            [remotePeer.peerId]: {
              ...cur,
              connectionState: pc.connectionState,
            },
          };
        });
        if (rt.disconnectTimer) {
          clearTimeout(rt.disconnectTimer);
          rt.disconnectTimer = null;
        }
        if (pc.connectionState === "failed") {
          if (rt.isInitiator) pc.restartIce();
        } else if (pc.connectionState === "disconnected") {
          rt.disconnectTimer = setTimeout(() => {
            if (pc.connectionState === "disconnected" && rt.isInitiator) {
              pc.restartIce();
            }
          }, 2500);
        }
      };

      if (isInitiator) {
        pc.onnegotiationneeded = async () => {
          if (rt.makingOffer || pc.signalingState !== "stable") return;
          try {
            rt.makingOffer = true;
            await pc.setLocalDescription();
            if (pc.localDescription) {
              sendSignal(remotePeer.peerId, "offer", pc.localDescription.toJSON());
            }
          } catch {
            // ignore transient negotiation errors during teardown
          } finally {
            rt.makingOffer = false;
          }
        };

        // Only the initiator creates the initial audio+video sendrecv transceivers and sends the offer.
        // The responder attaches its tracks to the matching remote-created transceivers upon receiving the offer!
        const audioTrack = activeAudioTrackRef.current;
        const videoTrack = activeVideoTrackRef.current;

        const audioTransceiver = audioTrack
          ? pc.addTransceiver(audioTrack, {
              direction: "sendrecv",
              streams: cameraStreamRef.current ? [cameraStreamRef.current] : [],
            })
          : pc.addTransceiver("audio", { direction: "sendrecv" });
        rt.audioSender = audioTransceiver.sender;

        const videoTransceiver = videoTrack
          ? pc.addTransceiver(videoTrack, {
              direction: "sendrecv",
              streams: screenStreamRef.current
                ? [screenStreamRef.current]
                : cameraStreamRef.current
                ? [cameraStreamRef.current]
                : [],
            })
          : pc.addTransceiver("video", { direction: "sendrecv" });
        rt.videoSender = videoTransceiver.sender;
        if (videoTrack) {
          void applyVideoSenderQuality(
            rt.videoSender,
            Boolean(screenStreamRef.current)
          );
        }
      }

      return rt;
    },
    [peerId, sendSignal]
  );

  const handleSignal = useCallback(
    (
      fromPeerId: string,
      signalType: CallSignalType,
      payload: unknown
    ) => {
      let rt = peersRef.current.get(fromPeerId);
      if (!rt) {
        const userId = fromPeerId.split(":")[0] || fromPeerId;
        rt = ensurePeerConnection({
          peerId: fromPeerId,
          userId,
          name: "Teammate",
          avatarUrl: null,
          micOn: true,
          camOn: true,
          screenOn: false,
          joinedAt: new Date().toISOString(),
        });
      }

      const targetRt = rt;
      // Serialize all signaling operations per peer so offers/answers/ICE never race
      targetRt.signalQueue = targetRt.signalQueue.then(async () => {
        const { pc } = targetRt;
        if (pc.signalingState === "closed") return;
        const polite = peerId < fromPeerId;

        try {
          if (signalType === "offer" || signalType === "answer") {
            const description = payload as RTCSessionDescriptionInit;
            const offerCollision =
              description.type === "offer" &&
              (targetRt.makingOffer || pc.signalingState !== "stable");

            targetRt.ignoreOffer = !polite && offerCollision;
            if (targetRt.ignoreOffer) return;

            await pc.setRemoteDescription(description);

            // On responder receiving an offer, bind local audio & video tracks directly
            // onto the exact remote-created transceivers so both sides share 1 audio + 1 video m-line!
            if (description.type === "offer") {
              const transceivers = pc.getTransceivers();
              const audioTr = transceivers.find(
                (t) =>
                  t.receiver.track?.kind === "audio" ||
                  t.sender.track?.kind === "audio"
              );
              const videoTr = transceivers.find(
                (t) =>
                  t.receiver.track?.kind === "video" ||
                  t.sender.track?.kind === "video"
              );

              if (audioTr) {
                audioTr.direction = "sendrecv";
                targetRt.audioSender = audioTr.sender;
                const aTrack = activeAudioTrackRef.current;
                if (aTrack && audioTr.sender.track !== aTrack) {
                  await audioTr.sender.replaceTrack(aTrack).catch(() => {});
                }
              }

              if (videoTr) {
                videoTr.direction = "sendrecv";
                targetRt.videoSender = videoTr.sender;
                const vTrack = activeVideoTrackRef.current;
                if (vTrack && videoTr.sender.track !== vTrack) {
                  await videoTr.sender.replaceTrack(vTrack).catch(() => {});
                  await applyVideoSenderQuality(
                    videoTr.sender,
                    Boolean(screenStreamRef.current)
                  );
                }
              }

              await pc.setLocalDescription();
              if (pc.localDescription) {
                sendSignal(fromPeerId, "answer", pc.localDescription.toJSON());
              }
            }

            if (targetRt.pendingIce.length > 0) {
              const queued = [...targetRt.pendingIce];
              targetRt.pendingIce = [];
              for (const cand of queued) {
                await pc.addIceCandidate(cand).catch(() => {});
              }
            }
          } else if (signalType === "ice") {
            const candidate = payload as RTCIceCandidateInit;
            if (pc.remoteDescription) {
              await pc.addIceCandidate(candidate).catch(() => {});
            } else {
              targetRt.pendingIce.push(candidate);
            }
          }
        } catch {
          // ignore stale signaling packets
        }
      });
    },
    [ensurePeerConnection, peerId, sendSignal]
  );

  const teardownCall = useCallback(
    (notifyServer = true) => {
      if (leftRef.current) return;
      leftRef.current = true;

      stopOutgoingCallTone();
      stopIncomingCallRingtone();

      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }

      for (const id of Array.from(peersRef.current.keys())) {
        closePeer(id);
      }
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
      screenStreamRef.current = null;
      activeVideoTrackRef.current = null;
      activeAudioTrackRef.current = null;
      earlyEventsRef.current = [];

      if (notifyServer && joinedRef.current) {
        joinedRef.current = false;
        void postCallAction({
          action: "leave",
          roomId: session.roomId,
          peerId,
        });
      }
    },
    [closePeer, peerId, postCallAction, session.roomId]
  );

  const cleanupAndLeave = useCallback(
    (notifyServer = true) => {
      if (!leftRef.current) {
        void playCallEndedChime();
      }
      teardownCall(notifyServer);
      onEnded();
    },
    [onEnded, teardownCall]
  );

  const processCallEvent = useCallback(
    (ev: ChatStreamEvent) => {
      if (ev.kind === "call-peer-joined" && ev.roomId === session.roomId) {
        if (ev.peer.peerId === peerId) return;
        stopOutgoingCallTone();
        void playCallJoinedChime();
        ensurePeerConnection(ev.peer);
      } else if (ev.kind === "call-peer-left" && ev.roomId === session.roomId) {
        closePeer(ev.peerId);
        void playCallEndedChime();
      } else if (
        ev.kind === "call-peer-updated" &&
        ev.roomId === session.roomId
      ) {
        if (ev.peer.peerId === peerId) return;
        setRemotePeers((prev) => {
          const cur = prev[ev.peer.peerId];
          if (!cur) return prev;
          if (!cur.peer.handRaised && ev.peer.handRaised) {
            void playHandRaisedChime();
            toast.info(`${ev.peer.name} raised their hand`);
          }
          return {
            ...prev,
            [ev.peer.peerId]: {
              ...cur,
              peer: ev.peer,
            },
          };
        });
      } else if (
        ev.kind === "call-signal" &&
        ev.roomId === session.roomId &&
        ev.toPeerId === peerId
      ) {
        void handleSignal(ev.fromPeerId, ev.signalType, ev.payload);
      } else if (ev.kind === "call-declined" && ev.roomId === session.roomId) {
        toast.info(`${ev.declinedBy.name} declined the call`);
        if (ev.endedCall) {
          cleanupAndLeave(false);
        }
      }
    },
    [
      cleanupAndLeave,
      closePeer,
      ensurePeerConnection,
      handleSignal,
      peerId,
      session.roomId,
    ]
  );

  // Acquire media + join room on mount
  useEffect(() => {
    let cancelled = false;
    leftRef.current = false;
    joinedRef.current = false;
    earlyEventsRef.current = [];

    const start = async () => {
      let initialMic = false;
      let initialCam = false;
      let acquiredStream: MediaStream | null = null;

      if (
        typeof navigator !== "undefined" &&
        navigator.mediaDevices?.getUserMedia
      ) {
        try {
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: session.initialVideo
              ? {
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                  facingMode: "user",
                }
              : false,
          });
          initialMic = acquiredStream.getAudioTracks().length > 0;
          initialCam = acquiredStream.getVideoTracks().length > 0;
        } catch {
          if (session.initialVideo) {
            try {
              acquiredStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                },
                video: false,
              });
              initialMic = acquiredStream.getAudioTracks().length > 0;
              initialCam = false;
              toast.info("Joined with audio only (camera unavailable).");
            } catch {
              toast.info(
                "Joined in listen-only mode (microphone & camera blocked)."
              );
            }
          } else {
            toast.info("Joined in listen-only mode (microphone unavailable).");
          }
        }
      } else {
        toast.info("Media devices require HTTPS — joined in listen-only mode.");
      }

      if (cancelled) {
        acquiredStream?.getTracks().forEach((t) => t.stop());
        return;
      }

      cameraStreamRef.current = acquiredStream;
      const initAudioTrack = acquiredStream?.getAudioTracks()[0] ?? null;
      const initVideoTrack = acquiredStream?.getVideoTracks()[0] ?? null;
      if (initAudioTrack) {
        initAudioTrack.onended = () => {
          if (leftRef.current) return;
          activeAudioTrackRef.current = null;
          setMicOn(false);
          void postCallAction({
            action: "media-state",
            roomId: session.roomId,
            peerId,
            micOn: false,
          });
        };
      }
      if (initVideoTrack) {
        initVideoTrack.onended = () => {
          if (leftRef.current) return;
          if (!screenStreamRef.current) {
            activeVideoTrackRef.current = null;
          }
          setCamOn(false);
          void postCallAction({
            action: "media-state",
            roomId: session.roomId,
            peerId,
            camOn: false,
          });
        };
      }
      activeAudioTrackRef.current = initAudioTrack;
      activeVideoTrackRef.current = initVideoTrack;
      setMicOn(initialMic);
      setCamOn(initialCam);
      setLocalDisplayStream(acquiredStream);

      const joinRes = (await postCallAction({
        action: "join",
        roomId: session.roomId,
        conversationId: session.conversationId,
        meetingId: session.meetingId ?? null,
        title: session.title,
        peerId,
        micOn: initialMic,
        camOn: initialCam,
        mode: session.initialVideo ? "video" : "audio",
      })) as {
        data?: {
          existingPeers?: CallParticipantDTO[];
          iceServers?: IceServerConfig[];
        };
      } | null;

      if (cancelled) {
        if (joinRes?.data) {
          void postCallAction({
            action: "leave",
            roomId: session.roomId,
            peerId,
          });
        }
        return;
      }

      if (!joinRes?.data) {
        toast.error("Couldn't join the call room.");
        cleanupAndLeave(false);
        return;
      }

      joinedRef.current = true;

      if (joinRes.data.iceServers?.length) {
        iceServersRef.current = joinRes.data.iceServers;
      }

      const existingPeers = joinRes.data.existingPeers ?? [];
      for (const peer of existingPeers) {
        ensurePeerConnection(peer);
      }

      // Flush any SSE signals/joins that arrived while getUserMedia + join were in flight
      if (earlyEventsRef.current.length > 0) {
        const queued = [...earlyEventsRef.current];
        earlyEventsRef.current = [];
        for (const ev of queued) {
          processCallEvent(ev);
        }
      }

      if (existingPeers.length === 0) {
        startOutgoingCallTone();
      } else {
        stopOutgoingCallTone();
        void playCallJoinedChime();
      }
      setJoining(false);
    };

    void start();

    const heartbeat = setInterval(() => {
      if (!leftRef.current && joinedRef.current) {
        void postCallAction({
          action: "heartbeat",
          roomId: session.roomId,
          peerId,
        });
      }
    }, 15_000);

    const onPageHide = () => {
      if (leftRef.current || !joinedRef.current) return;
      leftRef.current = true;
      joinedRef.current = false;
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        const blob = new Blob(
          [
            JSON.stringify({
              action: "leave",
              roomId: session.roomId,
              peerId,
            }),
          ],
          { type: "application/json" }
        );
        navigator.sendBeacon("/api/chat/calls", blob);
      }
    };
    window.addEventListener("pagehide", onPageHide);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        for (const rt of peersRef.current.values()) {
          if (
            rt.isInitiator &&
            (rt.pc.connectionState === "disconnected" ||
              rt.pc.connectionState === "failed")
          ) {
            rt.pc.restartIce();
          }
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      clearInterval(heartbeat);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      teardownCall(true);
    };
  }, [
    cleanupAndLeave,
    ensurePeerConnection,
    peerId,
    postCallAction,
    processCallEvent,
    session.conversationId,
    session.initialVideo,
    session.meetingId,
    session.roomId,
    session.title,
    teardownCall,
  ]);

  // Subscribe to SSE signaling & room events
  useEffect(() => {
    return subscribeCallEvents((ev) => {
      if (!joinedRef.current) {
        if (
          (ev.kind === "call-peer-joined" ||
            ev.kind === "call-peer-left" ||
            ev.kind === "call-peer-updated" ||
            ev.kind === "call-declined") &&
          ev.roomId === session.roomId
        ) {
          earlyEventsRef.current.push(ev);
          return;
        }
        if (
          ev.kind === "call-signal" &&
          ev.roomId === session.roomId &&
          ev.toPeerId === peerId
        ) {
          earlyEventsRef.current.push(ev);
          return;
        }
        return;
      }
      processCallEvent(ev);
    });
  }, [peerId, processCallEvent, session.roomId, subscribeCallEvents]);

  // Call duration clock
  useEffect(() => {
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const syncOutboundTrack = useCallback(
    async (
      kind: "audio" | "video",
      track: MediaStreamTrack | null,
      isScreen = false
    ) => {
      for (const rt of peersRef.current.values()) {
        const sender = kind === "audio" ? rt.audioSender : rt.videoSender;
        const transceiver = rt.pc
          .getTransceivers()
          .find((tr) => tr.sender === sender);
        if (sender) {
          if (transceiver && transceiver.direction !== "sendrecv") {
            transceiver.direction = "sendrecv";
          }
          await sender.replaceTrack(track).catch(() => {});
          if (kind === "video" && track) {
            await applyVideoSenderQuality(sender, isScreen);
          }
        }
      }
    },
    []
  );

  const toggleMic = async () => {
    const track = activeAudioTrackRef.current;
    if (track && track.readyState === "live") {
      const next = !micOn;
      track.enabled = next;
      setMicOn(next);
      void postCallAction({
        action: "media-state",
        roomId: session.roomId,
        peerId,
        micOn: next,
      });
      return;
    }

    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const newTrack = s.getAudioTracks()[0];
      if (!newTrack) return;
      newTrack.onended = () => {
        if (leftRef.current) return;
        activeAudioTrackRef.current = null;
        setMicOn(false);
        void postCallAction({
          action: "media-state",
          roomId: session.roomId,
          peerId,
          micOn: false,
        });
      };
      activeAudioTrackRef.current = newTrack;
      if (!cameraStreamRef.current) {
        cameraStreamRef.current = new MediaStream([newTrack]);
      } else {
        for (const old of cameraStreamRef.current.getAudioTracks()) {
          cameraStreamRef.current.removeTrack(old);
        }
        cameraStreamRef.current.addTrack(newTrack);
      }
      await syncOutboundTrack("audio", newTrack);
      setMicOn(true);
      void postCallAction({
        action: "media-state",
        roomId: session.roomId,
        peerId,
        micOn: true,
      });
    } catch {
      toast.error("Microphone permission denied.");
    }
  };

  const toggleCam = async () => {
    if (screenOn) {
      toast.info("Stop screen sharing before toggling your camera.");
      return;
    }

    const existingTrack = cameraStreamRef.current?.getVideoTracks()[0];
    if (existingTrack && existingTrack.readyState === "live") {
      const next = !camOn;
      existingTrack.enabled = next;
      activeVideoTrackRef.current = next ? existingTrack : null;
      if (next) {
        await syncOutboundTrack("video", existingTrack, false);
      }
      setCamOn(next);
      setLocalDisplayStream(
        cameraStreamRef.current
          ? new MediaStream(cameraStreamRef.current.getTracks())
          : null
      );
      void postCallAction({
        action: "media-state",
        roomId: session.roomId,
        peerId,
        camOn: next,
      });
      return;
    }

    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user",
        },
      });
      const newTrack = s.getVideoTracks()[0];
      if (!newTrack) return;
      if (!cameraStreamRef.current) {
        cameraStreamRef.current = new MediaStream([newTrack]);
      } else {
        cameraStreamRef.current.addTrack(newTrack);
      }
      activeVideoTrackRef.current = newTrack;
      await syncOutboundTrack("video", newTrack);
      setCamOn(true);
      setLocalDisplayStream(
        new MediaStream(cameraStreamRef.current.getTracks())
      );
      void postCallAction({
        action: "media-state",
        roomId: session.roomId,
        peerId,
        camOn: true,
      });
    } catch {
      toast.error("Camera unavailable or permission denied.");
    }
  };

  const stopScreenShare = useCallback(async () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;

    const camTrack = cameraStreamRef.current?.getVideoTracks()[0] ?? null;
    const restoredTrack =
      camTrack && camTrack.readyState === "live" && camTrack.enabled
        ? camTrack
        : null;
    activeVideoTrackRef.current = restoredTrack;
    await syncOutboundTrack("video", restoredTrack);

    setScreenOn(false);
    setLocalDisplayStream(
      cameraStreamRef.current
        ? new MediaStream(cameraStreamRef.current.getTracks())
        : null
    );
    void postCallAction({
      action: "media-state",
      roomId: session.roomId,
      peerId,
      screenOn: false,
      camOn: Boolean(restoredTrack),
    });
  }, [peerId, postCallAction, session.roomId, syncOutboundTrack]);

  const toggleScreenShare = async () => {
    if (screenOn) {
      await stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error("Screen sharing is not supported in this browser.");
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1920, max: 1920 },
          height: { ideal: 1080, max: 1080 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      // Hint WebRTC encoder to prioritize sharp text/UI clarity over motion blur
      if ("contentHint" in screenTrack) {
        screenTrack.contentHint = "detail";
      }

      screenStreamRef.current = displayStream;
      activeVideoTrackRef.current = screenTrack;
      screenTrack.onended = () => {
        void stopScreenShare();
      };

      await syncOutboundTrack("video", screenTrack, true);
      setScreenOn(true);
      setLocalDisplayStream(displayStream);
      // Clear forced grid so presentation spotlights naturally
      setPinnedId((prev) => (prev === "grid" ? null : prev));
      void postCallAction({
        action: "media-state",
        roomId: session.roomId,
        peerId,
        screenOn: true,
      });
    } catch {
      // User dismissed browser share dialog
    }
  };

  const toggleHand = () => {
    const next = !handRaised;
    setHandRaised(next);
    if (next) void playHandRaisedChime();
    void postCallAction({
      action: "media-state",
      roomId: session.roomId,
      peerId,
      handRaised: next,
    });
  };

  // Keyboard shortcuts while call stage is active (M = mic, V = camera, H = raise hand)
  const shortcutHandlersRef = useRef({ toggleMic, toggleCam, toggleHand });
  shortcutHandlersRef.current = { toggleMic, toggleCam, toggleHand };
  useEffect(() => {
    if (minimized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "m") {
        e.preventDefault();
        void shortcutHandlersRef.current.toggleMic();
      } else if (key === "v") {
        e.preventDefault();
        void shortcutHandlersRef.current.toggleCam();
      } else if (key === "h") {
        e.preventDefault();
        shortcutHandlersRef.current.toggleHand();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [minimized]);

  // Build unified ordered tile list (remote peers + local)
  const allTiles = useMemo<TileItem[]>(() => {
    const localTile: TileItem = {
      id: "local",
      name: me.name,
      avatarUrl: me.avatarUrl,
      seed: me.id,
      stream: localDisplayStream,
      micOn,
      camOn,
      screenOn,
      handRaised,
      isLocal: true,
    };
    const remotes: TileItem[] = Object.values(remotePeers).map(
      ({ peer, stream, connectionState }) => ({
        id: peer.peerId,
        name: peer.name,
        avatarUrl: peer.avatarUrl,
        seed: peer.userId,
        stream,
        micOn: peer.micOn,
        camOn: peer.camOn,
        screenOn: peer.screenOn,
        handRaised: Boolean(peer.handRaised),
        isLocal: false,
        connectionState,
      })
    );
    return [localTile, ...remotes];
  }, [
    camOn,
    handRaised,
    localDisplayStream,
    me.avatarUrl,
    me.id,
    me.name,
    micOn,
    remotePeers,
    screenOn,
  ]);

  const totalCount = allTiles.length;

  // Auto-spotlight whoever is currently presenting (remote presenter takes priority over local)
  const presentingTile = useMemo(() => {
    const remotePresenter = allTiles.find((t) => !t.isLocal && t.screenOn);
    if (remotePresenter) return remotePresenter;
    return allTiles.find((t) => t.screenOn) ?? null;
  }, [allTiles]);

  const spotlightTile = useMemo(() => {
    if (totalCount <= 1) return null;
    if (pinnedId === "grid") return null;
    if (pinnedId) {
      return allTiles.find((t) => t.id === pinnedId) ?? null;
    }
    return presentingTile;
  }, [allTiles, pinnedId, presentingTile, totalCount]);

  const filmstripTiles = useMemo(() => {
    if (!spotlightTile) return [];
    return allTiles.filter((t) => t.id !== spotlightTile.id);
  }, [allTiles, spotlightTile]);

  const togglePinTile = useCallback(
    (tileId: string) => {
      setPinnedId((prev) => {
        if (prev === tileId) return "grid";
        if (!prev && spotlightTile?.id === tileId) return "grid";
        return tileId;
      });
    },
    [spotlightTile?.id]
  );

  // Floating Picture-in-Picture Dock when minimized
  if (minimized) {
    const primaryTile =
      spotlightTile ?? allTiles.find((t) => !t.isLocal) ?? allTiles[0];
    return (
      <div className="fixed bottom-5 right-5 z-[95] w-[312px] overflow-hidden rounded-[22px] border border-white/[0.12] bg-[#12141A]/95 text-white shadow-[0_24px_60px_-14px_rgba(0,0,0,0.85)] backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-xs font-semibold">
              {session.title}
            </span>
          </div>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#9CA3B2]">
            {formatDuration(elapsed)}
          </span>
        </div>

        <div className="h-[164px] p-2">
          <ParticipantVideoTile tile={primaryTile} compact />
        </div>

        <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] text-[#9CA3B2]">
            <Users className="h-3.5 w-3.5" />
            {totalCount}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void toggleMic()}
              aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full transition-colors",
                micOn
                  ? "bg-white/[0.08] text-white hover:bg-white/[0.15]"
                  : "bg-red-500/85 text-white hover:bg-red-500"
              )}
            >
              {micOn ? (
                <Mic className="h-3.5 w-3.5" />
              ) : (
                <MicOff className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              aria-label="Expand call"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white transition-colors hover:bg-white/[0.15]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => cleanupAndLeave(true)}
              aria-label="Leave call"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-red-600 text-white transition-colors hover:bg-red-500"
            >
              <PhoneHangUp className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-label={`Call: ${session.title}`}
      className="fixed inset-0 z-[95] flex flex-col bg-[#0B0C10] text-white"
    >
      {/* Main Video Stage + Optional Participants Drawer */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="relative min-w-0 flex-1 overflow-hidden p-3 sm:p-4">
        {spotlightTile ? (
          /* Spotlight / Presentation View: Giant Main Stage + Right/Bottom Filmstrip */
          <div className="flex h-full w-full flex-col gap-3 md:flex-row">
            <div className="min-h-0 flex-1">
              <ParticipantVideoTile
                tile={spotlightTile}
                pinned
                onTogglePin={() => togglePinTile(spotlightTile.id)}
              />
            </div>

            <aside className="flex shrink-0 gap-2.5 overflow-x-auto md:w-[236px] md:flex-col md:overflow-y-auto md:overflow-x-hidden lg:w-[276px]">
              {filmstripTiles.map((tile) => (
                <div
                  key={tile.id}
                  className="aspect-video h-[112px] shrink-0 md:h-auto md:w-full"
                >
                  <ParticipantVideoTile
                    tile={tile}
                    compact
                    inFilmstrip
                    onTogglePin={() => togglePinTile(tile.id)}
                  />
                </div>
              ))}
            </aside>
          </div>
        ) : totalCount === 1 ? (
          /* Solo stage */
          <div className="mx-auto flex h-full w-full max-w-5xl items-center justify-center">
            <div className="h-full max-h-[82vh] w-full">
              <ParticipantVideoTile tile={allTiles[0]} />
            </div>
          </div>
        ) : totalCount === 2 ? (
          /* Clean 1-on-1 side-by-side split */
          <div className="grid h-full w-full grid-cols-1 gap-3 md:grid-cols-2">
            {allTiles.map((tile) => (
              <ParticipantVideoTile
                key={tile.id}
                tile={tile}
                onTogglePin={() => togglePinTile(tile.id)}
              />
            ))}
          </div>
        ) : totalCount === 3 ? (
          /* Balanced 3-person layout: 2 on top, 1 centered on bottom (no dead corner!) */
          <div className="grid h-full w-full grid-cols-1 gap-3 sm:grid-cols-6 sm:grid-rows-2">
            <div className="sm:col-span-3">
              <ParticipantVideoTile
                tile={allTiles[0]}
                onTogglePin={() => togglePinTile(allTiles[0].id)}
              />
            </div>
            <div className="sm:col-span-3">
              <ParticipantVideoTile
                tile={allTiles[1]}
                onTogglePin={() => togglePinTile(allTiles[1].id)}
              />
            </div>
            <div className="sm:col-span-4 sm:col-start-2">
              <ParticipantVideoTile
                tile={allTiles[2]}
                onTogglePin={() => togglePinTile(allTiles[2].id)}
              />
            </div>
          </div>
        ) : (
          /* 4+ balanced responsive grid */
          <div
            className={cn(
              "grid h-full w-full auto-rows-fr gap-3",
              totalCount <= 4
                ? "grid-cols-1 sm:grid-cols-2"
                : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            )}
          >
            {allTiles.map((tile) => (
              <ParticipantVideoTile
                key={tile.id}
                tile={tile}
                onTogglePin={() => togglePinTile(tile.id)}
              />
            ))}
          </div>
        )}

        {!joining && totalCount === 1 && (
          <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full border border-white/[0.10] bg-[#14161D]/90 px-4 py-1.5 text-xs text-[#A1A8B6] backdrop-blur-md">
            Waiting for teammates to join…
          </div>
        )}
      </main>

        {showPeople && (
          <aside
            aria-label="Call participants"
            className="flex h-full w-full shrink-0 flex-col border-l border-white/[0.08] bg-[#12141B] text-white sm:w-[300px]"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#E29763]" />
                <h3 className="text-sm font-semibold">
                  People ({totalCount})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPeople(false)}
                aria-label="Close participants list"
                className="rounded-full p-1 text-[#9CA3B2] transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
              {[...allTiles]
                .sort((a, b) => Number(b.handRaised) - Number(a.handRaised))
                .map((tile) => {
                const isPinned = spotlightTile?.id === tile.id;
                return (
                  <li
                    key={tile.id}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl border px-2.5 py-2",
                      tile.handRaised
                        ? "border-amber-400/40 bg-amber-400/10"
                        : "border-white/[0.06] bg-white/[0.03]"
                    )}
                  >
                    <UserAvatar
                      name={tile.name}
                      avatarUrl={tile.avatarUrl}
                      seed={tile.seed}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-white">
                        {tile.name}
                        {tile.isLocal ? " (You)" : ""}
                      </p>
                      <p className="text-[10.5px] text-[#9CA3B2]">
                        {tile.handRaised
                          ? "Hand raised"
                          : tile.screenOn
                          ? "Presenting screen"
                          : !tile.isLocal &&
                            (tile.connectionState === "new" ||
                              tile.connectionState === "connecting")
                          ? "Connecting…"
                          : tile.micOn
                          ? "In call"
                          : "Muted"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        title={tile.micOn ? "Mic on" : "Mic muted"}
                        className={cn(
                          "flex h-6 w-6 items-center justify-center rounded-full",
                          tile.micOn
                            ? "text-[#9CA3B2]"
                            : "bg-red-500/20 text-red-400"
                        )}
                      >
                        {tile.micOn ? (
                          <Mic className="h-3.5 w-3.5" />
                        ) : (
                          <MicOff className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <span
                        title={tile.camOn ? "Camera on" : "Camera off"}
                        className={cn(
                          "flex h-6 w-6 items-center justify-center rounded-full",
                          tile.camOn
                            ? "text-[#9CA3B2]"
                            : "bg-white/[0.06] text-[#6B7280]"
                        )}
                      >
                        {tile.camOn ? (
                          <Video className="h-3.5 w-3.5" />
                        ) : (
                          <VideoOff className="h-3.5 w-3.5" />
                        )}
                      </span>
                      {totalCount > 1 && (
                        <button
                          type="button"
                          onClick={() => togglePinTile(tile.id)}
                          title={isPinned ? "Unpin" : "Pin to main stage"}
                          aria-label={isPinned ? "Unpin" : "Pin to main stage"}
                          className={cn(
                            "flex h-6 w-6 items-center justify-center rounded-full transition-colors",
                            isPinned
                              ? "bg-[#E29763] text-[#1A120C]"
                              : "text-[#9CA3B2] hover:bg-white/[0.10] hover:text-white"
                          )}
                        >
                          {isPinned ? (
                            <PinOff className="h-3 w-3" />
                          ) : (
                            <Pin className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </aside>
        )}
      </div>

      {/* Google Meet-style Bottom Control Bar */}
      <footer className="flex h-[76px] shrink-0 items-center justify-between gap-3 border-t border-white/[0.06] bg-[#0F1116] px-4 sm:px-6">
        {/* Left: Live time & Call title */}
        <div className="hidden min-w-0 flex-1 items-center gap-2.5 md:flex">
          <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            <span className="font-mono tabular-nums">
              {formatDuration(elapsed)}
            </span>
          </span>
          <span className="h-3.5 w-px bg-white/[0.12]" />
          <h2 className="truncate text-[13.5px] font-medium text-[#E6E9F0]">
            {session.title}
          </h2>
        </div>

        {/* Center: Primary Call Controls */}
        <div className="mx-auto flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => void toggleMic()}
            aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
            title={micOn ? "Mute" : "Unmute"}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-all",
              micOn
                ? "bg-[#232631] text-white hover:bg-[#2E3240]"
                : "bg-red-500 text-white hover:bg-red-400"
            )}
          >
            {micOn ? (
              <Mic className="h-5 w-5" />
            ) : (
              <MicOff className="h-5 w-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void toggleCam()}
            aria-label={camOn ? "Turn camera off" : "Turn camera on"}
            title={camOn ? "Camera off" : "Camera on"}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-all",
              camOn
                ? "bg-[#232631] text-white hover:bg-[#2E3240]"
                : "bg-red-500 text-white hover:bg-red-400"
            )}
          >
            {camOn ? (
              <Video className="h-5 w-5" />
            ) : (
              <VideoOff className="h-5 w-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void toggleScreenShare()}
            aria-label={screenOn ? "Stop presenting" : "Present screen"}
            title={screenOn ? "Stop presenting" : "Present screen"}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-all",
              screenOn
                ? "bg-[#E29763] text-[#1A120C] hover:bg-[#EEAB7A]"
                : "bg-[#232631] text-white hover:bg-[#2E3240]"
            )}
          >
            {screenOn ? (
              <ScreenShareOff className="h-5 w-5" />
            ) : (
              <ScreenShare className="h-5 w-5" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleHand}
            aria-label={handRaised ? "Lower hand" : "Raise hand"}
            title={handRaised ? "Lower hand" : "Raise hand"}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-all",
              handRaised
                ? "bg-amber-400 text-[#1A120C] hover:bg-amber-300"
                : "bg-[#232631] text-white hover:bg-[#2E3240]"
            )}
          >
            <Hand className="h-5 w-5" />
          </button>

          {totalCount > 1 && (
            <button
              type="button"
              onClick={() =>
                setPinnedId((prev) =>
                  spotlightTile ? "grid" : prev === "grid" ? allTiles[1]?.id ?? null : allTiles[1]?.id ?? null
                )
              }
              aria-label={
                spotlightTile ? "Switch to grid view" : "Spotlight speaker"
              }
              title={
                spotlightTile ? "Switch to grid view" : "Spotlight view"
              }
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-full transition-all",
                spotlightTile
                  ? "bg-white/[0.16] text-white hover:bg-white/[0.24]"
                  : "bg-[#232631] text-white hover:bg-[#2E3240]"
              )}
            >
              <LayoutGrid className="h-5 w-5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => cleanupAndLeave(true)}
            aria-label="Leave call"
            title="Leave call"
            className="ml-1 inline-flex h-11 items-center gap-2 rounded-full bg-red-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-red-500"
          >
            <PhoneHangUp className="h-4 w-4" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>

        {/* Right: Participant list toggle + Minimize */}
        <div className="flex flex-1 items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowPeople((v) => !v)}
            aria-label="Toggle participants list"
            aria-pressed={showPeople}
            title="Show people in call"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium tabular-nums transition-colors",
              showPeople
                ? "bg-[#E29763] text-[#1A120C]"
                : "bg-white/[0.06] text-[#D5DAE4] hover:bg-white/[0.14] hover:text-white"
            )}
          >
            <Users
              className={cn(
                "h-3.5 w-3.5",
                showPeople ? "text-[#1A120C]" : "text-[#E29763]"
              )}
            />
            {totalCount}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Minimize to floating view"
            aria-label="Minimize to floating view"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-[#D5DAE4] transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            <Minimize2 className="h-4 w-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
