"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Columns3,
  Copy,
  Eye,
  Hand,
  LayoutGrid,
  Lock,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Pencil,
  PhoneHangUp,
  Pin,
  PinOff,
  ScreenShare,
  ScreenShareOff,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Users,
  Video,
  VideoOff,
} from "@/components/icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/avatar";
import {
  playCallEndedChime,
  playCallJoinedChime,
} from "@/lib/notifications/call-sounds";
import {
  MeetingSidePanels,
  type SidePanelTab,
} from "@/components/meetings/meeting-side-panels";
import type { PreJoinJoinOptions } from "@/components/meetings/meeting-prejoin";
import type { IceServerConfig } from "@/lib/chat/types";
import type {
  LivePeerDTO,
  MeetingAnnotationStroke,
  MeetingBreakoutRoomDTO,
  MeetingCapabilities,
  MeetingChatMessageDTO,
  MeetingParticipantDTO,
  MeetingPollDTO,
  MeetingQaItemDTO,
  MeetingRealtimeEvent,
  MeetingSummaryDTO,
  MeetingTranscriptSegmentDTO,
} from "@/lib/meetings/types";

interface RemotePeerRuntime {
  pc: RTCPeerConnection;
  isInitiator: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingIce: RTCIceCandidateInit[];
  cameraStream: MediaStream;
  screenStream: MediaStream;
  audioSender: RTCRtpSender | null;
  cameraSender: RTCRtpSender | null;
  screenSender: RTCRtpSender | null;
  screenAudioSender: RTCRtpSender | null;
  signalQueue: Promise<void>;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

async function applyMeetingVideoQuality(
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
    // browser does not support all encoding parameters
  }
}

interface RemotePeerView {
  peer: LivePeerDTO;
  cameraStream: MediaStream | null;
  screenStream: MediaStream | null;
  connectionState: RTCPeerConnectionState;
}

interface StageTile {
  id: string;
  peerId: string;
  kind: "camera" | "presentation";
  name: string;
  avatarUrl: string | null;
  seed: string;
  stream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  speaking: boolean;
  handRaised: boolean;
  isLocal: boolean;
  role: string;
  connectionState?: RTCPeerConnectionState;
}

const REACTION_EMOJIS = ["👍", "❤️", "😂", "🎉", "👏", "🔥"];
const CAPTION_LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "es-ES", label: "Spanish" },
  { code: "fr-FR", label: "French" },
  { code: "de-DE", label: "German" },
  { code: "hi-IN", label: "Hindi" },
  { code: "ne-NP", label: "Nepali" },
  { code: "ja-JP", label: "Japanese" },
];

function formatTimer(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function StageVideoTile({
  tile,
  pinned = false,
  compact = false,
  inFilmstrip = false,
  outputDeviceId,
  muteSpeaker = false,
  annotations = [],
  annotating = false,
  onAddStroke,
  onTogglePin,
}: {
  tile: StageTile;
  pinned?: boolean;
  compact?: boolean;
  inFilmstrip?: boolean;
  outputDeviceId?: string;
  muteSpeaker?: boolean;
  annotations?: MeetingAnnotationStroke[];
  annotating?: boolean;
  onAddStroke?: (stroke: Omit<MeetingAnnotationStroke, "authorName">) => void;
  onTogglePin?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<{ x: number; y: number }[] | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const hasVideo = Boolean(
    tile.stream &&
      (tile.kind === "presentation" || tile.camOn) &&
      tile.stream
        .getVideoTracks()
        .some((t) => t.readyState === "live" && t.enabled)
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== tile.stream) el.srcObject = tile.stream;
    if (tile.stream) el.play().catch(() => {});
  }, [tile.stream, hasVideo]);

  useEffect(() => {
    if (tile.isLocal) return;
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== tile.stream) el.srcObject = tile.stream;
    el.muted = muteSpeaker;
    if (
      outputDeviceId &&
      "setSinkId" in el &&
      typeof (el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }).setSinkId ===
        "function"
    ) {
      (el as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> })
        .setSinkId(outputDeviceId)
        .catch(() => {});
    }
    if (tile.stream) el.play().catch(() => {});
  }, [muteSpeaker, outputDeviceId, tile.isLocal, tile.stream]);

  useEffect(() => {
    const onFs = () =>
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Render synced presentation annotations
  useEffect(() => {
    if (tile.kind !== "presentation") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of annotations) {
      if (stroke.points.length < 2) continue;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(
        stroke.points[0].x * canvas.width,
        stroke.points[0].y * canvas.height
      );
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(
          stroke.points[i].x * canvas.width,
          stroke.points[i].y * canvas.height
        );
      }
      ctx.stroke();
    }
  }, [annotations, tile.kind]);

  const toggleFullscreen = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      toast.info("Fullscreen is blocked by this browser");
    }
  };

  const triggerPiP = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video || !("requestPictureInPicture" in video)) {
      toast.info("Picture-in-Picture is not supported for this tile");
      return;
    }
    try {
      if (document.pictureInPictureElement === video) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      toast.info("Picture-in-Picture requires active video");
    }
  };

  return (
    <div
      ref={containerRef}
      onDoubleClick={onTogglePin}
      onClick={inFilmstrip ? onTogglePin : undefined}
      className={cn(
        "group relative flex h-full w-full items-center justify-center overflow-hidden border bg-[#16181F] transition-all",
        isFullscreen ? "rounded-none border-0 bg-black" : "rounded-2xl",
        tile.speaking
          ? "border-[#E29763] ring-2 ring-[#E29763]/40"
          : pinned && !isFullscreen
          ? "border-white/[0.16]"
          : "border-white/[0.08]",
        inFilmstrip && "cursor-pointer hover:border-[#E29763]/60"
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
          tile.kind === "presentation" || isFullscreen
            ? "bg-black object-contain"
            : "object-cover",
          tile.isLocal && tile.kind === "camera" && "-scale-x-100",
          hasVideo
            ? "opacity-100"
            : "pointer-events-none absolute inset-0 opacity-0"
        )}
      />

      {tile.kind === "presentation" && (
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          onPointerDown={(e) => {
            if (!annotating) return;
            const rect = e.currentTarget.getBoundingClientRect();
            drawingRef.current = [
              {
                x: (e.clientX - rect.left) / rect.width,
                y: (e.clientY - rect.top) / rect.height,
              },
            ];
          }}
          onPointerMove={(e) => {
            if (!annotating || !drawingRef.current) return;
            const rect = e.currentTarget.getBoundingClientRect();
            drawingRef.current.push({
              x: (e.clientX - rect.left) / rect.width,
              y: (e.clientY - rect.top) / rect.height,
            });
          }}
          onPointerUp={() => {
            if (!annotating || !drawingRef.current) return;
            const pts = drawingRef.current;
            drawingRef.current = null;
            if (pts.length >= 2 && onAddStroke) {
              onAddStroke({
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                color: "#E29763",
                width: 4,
                points: pts,
              });
            }
          }}
          className={cn(
            "absolute inset-0 h-full w-full",
            annotating ? "cursor-crosshair pointer-events-auto" : "pointer-events-none"
          )}
        />
      )}

      {!hasVideo && (
        <div
          className={cn(
            "flex flex-col items-center justify-center text-center",
            compact ? "gap-1 p-2" : "gap-3 p-6"
          )}
        >
          <UserAvatar
            name={tile.name}
            avatarUrl={tile.avatarUrl}
            seed={tile.seed}
            size={compact ? "md" : "lg"}
            className={cn(
              "ring-2",
              tile.speaking ? "ring-[#E29763]" : "ring-white/[0.10]",
              compact ? "h-12 w-12 text-sm" : "h-20 w-20 text-xl"
            )}
          />
          {!tile.isLocal &&
            (tile.connectionState === "new" ||
              tile.connectionState === "connecting") && (
              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] text-[#9CA3B2]">
                Connecting…
              </span>
            )}
        </div>
      )}

      {/* Top-Left Hand Raised Badge */}
      {tile.handRaised && (
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-[#1A120C] shadow">
          <Hand className="h-3 w-3" />
          Hand raised
        </span>
      )}

      {/* Top-Right Hover Actions (Pin, PiP, Fullscreen) */}
      {!compact && (
        <div
          className={cn(
            "absolute right-3 top-3 flex items-center gap-1 rounded-full border border-white/[0.12] bg-black/65 p-1 backdrop-blur-md transition-opacity",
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
              aria-label={pinned ? "Unpin tile" : "Pin to main stage"}
              title={pinned ? "Unpin" : "Pin"}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full",
                pinned
                  ? "bg-[#E29763] text-[#1A120C]"
                  : "text-white/90 hover:bg-white/[0.14]"
              )}
            >
              {pinned ? (
                <PinOff className="h-3.5 w-3.5" />
              ) : (
                <Pin className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          {hasVideo && !isFullscreen && (
            <button
              type="button"
              onClick={(e) => void triggerPiP(e)}
              aria-label="Picture in Picture"
              title="Picture-in-Picture"
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/90 hover:bg-white/[0.14]"
            >
              <Columns3 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => void toggleFullscreen(e)}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/90 hover:bg-white/[0.14]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      )}

      {/* Bottom Name & Status Pill */}
      <div
        className={cn(
          "pointer-events-none absolute flex items-center justify-between gap-2",
          compact ? "bottom-2 left-2 right-2" : "bottom-3 left-3 right-3"
        )}
      >
        <div
          className={cn(
            "inline-flex min-w-0 max-w-[82%] items-center gap-1.5 rounded-full bg-black/65 font-medium text-white backdrop-blur-md",
            compact ? "px-2 py-0.5 text-[11px]" : "px-3 py-1 text-xs"
          )}
        >
          <span className="truncate">
            {tile.name}
            {tile.isLocal ? " (You)" : ""}
            {tile.kind === "presentation" ? " · Presentation" : ""}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!tile.micOn && tile.kind === "camera" && (
            <span
              className={cn(
                "flex items-center justify-center rounded-full bg-red-500/90 text-white",
                compact ? "h-5 w-5" : "h-7 w-7"
              )}
            >
              <MicOff className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function MeetingLiveRoom({
  meeting: initialMeeting,
  capabilities,
  peerId,
  myParticipant,
  initialPeers,
  initialParticipants,
  initialChat,
  initialPolls,
  initialQa,
  initialBreakouts,
  initialCaptureState,
  iceServers,
  joinOptions,
  guestToken,
  isHost,
  onLeft,
}: {
  meeting: MeetingSummaryDTO;
  capabilities: MeetingCapabilities;
  peerId: string;
  myParticipant: MeetingParticipantDTO;
  initialPeers: LivePeerDTO[];
  initialParticipants: MeetingParticipantDTO[];
  initialChat: MeetingChatMessageDTO[];
  initialPolls: MeetingPollDTO[];
  initialQa: MeetingQaItemDTO[];
  initialBreakouts: MeetingBreakoutRoomDTO[];
  initialCaptureState: {
    recordingActive: boolean;
    recordingId: string | null;
    transcribingActive: boolean;
  };
  iceServers: IceServerConfig[];
  joinOptions: PreJoinJoinOptions;
  guestToken: string | null;
  isHost: boolean;
  onLeft: (endedForAll?: boolean) => void;
}) {
  const [meeting, setMeeting] = useState<MeetingSummaryDTO>(initialMeeting);
  const [participants, setParticipants] =
    useState<MeetingParticipantDTO[]>(initialParticipants);
  const [myPart, setMyPart] = useState<MeetingParticipantDTO>(myParticipant);
  const [chatMessages, setChatMessages] =
    useState<MeetingChatMessageDTO[]>(initialChat);
  const [polls, setPolls] = useState<MeetingPollDTO[]>(initialPolls);
  const [qaItems, setQaItems] = useState<MeetingQaItemDTO[]>(initialQa);
  const [breakoutRooms, setBreakoutRooms] =
    useState<MeetingBreakoutRoomDTO[]>(initialBreakouts);
  const [captureState, setCaptureState] = useState(initialCaptureState);

  // Local media & controls
  const [micOn, setMicOn] = useState(!joinOptions.isCompanion && joinOptions.micOn);
  const [camOn, setCamOn] = useState(
    !joinOptions.isCompanion && !joinOptions.audioOnlyLowBandwidth && joinOptions.camOn
  );
  const [screenOn, setScreenOn] = useState(false);
  const [lowBandwidth, setLowBandwidth] = useState(joinOptions.audioOnlyLowBandwidth);
  const [handRaised, setHandRaised] = useState(false);
  const [hideSelfView, setHideSelfView] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"auto" | "grid" | "speaker">("auto");
  const [pinnedTileId, setPinnedTileId] = useState<string | null>(null);
  const [sideTab, setSideTab] = useState<SidePanelTab>(null);
  const [reactionMenuOpen, setReactionMenuOpen] = useState(false);
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [endMenuOpen, setEndMenuOpen] = useState(false);
  const [annotating, setAnnotating] = useState(false);
  const [annotations, setAnnotations] = useState<MeetingAnnotationStroke[]>([]);

  // Captions & Transcription (treated strictly as separate settings!)
  const [captionsOn, setCaptionsOn] = useState(false);
  const [captionLang, setCaptionLang] = useState("en-US");
  const [liveCaptions, setLiveCaptions] = useState<MeetingTranscriptSegmentDTO[]>([]);

  // Devices mid-call
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioId, setSelectedAudioId] = useState(joinOptions.audioDeviceId);
  const [selectedVideoId, setSelectedVideoId] = useState(joinOptions.videoDeviceId);
  const [selectedOutputId, setSelectedOutputId] = useState(joinOptions.outputDeviceId);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");

  // Streams & peers
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remotePeers, setRemotePeers] = useState<Record<string, RemotePeerView>>({});
  const [floatingReactions, setFloatingReactions] = useState<
    { id: string; emoji: string; senderName: string }[]
  >([]);
  const [elapsed, setElapsed] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);

  const peersRef = useRef<Map<string, RemotePeerRuntime>>(new Map());
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingStartRef = useRef<number>(0);
  const activeRecordingIdRef = useRef<string | null>(
    initialCaptureState.recordingId
  );
  const leftRef = useRef(false);
  const mediaReadyRef = useRef(false);
  const earlySignalsRef = useRef<
    Array<{
      fromPeerId: string;
      signalType: "offer" | "answer" | "ice";
      payload: unknown;
    }>
  >([]);
  const pushToTalkActiveRef = useRef(false);

  const apiHeaders = useMemo<Record<string, string>>(
    () => ({
      "Content-Type": "application/json",
      ...(guestToken ? { "x-meeting-guest-token": guestToken } : {}),
    }),
    [guestToken]
  );

  const postSignal = useCallback(
    async (payload: Record<string, unknown>) => {
      try {
        const res = await fetch(`/api/meetings/${meeting.id}/signal`, {
          method: "POST",
          headers: apiHeaders,
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.status === 403 && j.error) toast.error(j.error);
          return null;
        }
        return await res.json().catch(() => ({}));
      } catch {
        return null;
      }
    },
    [apiHeaders, meeting.id]
  );

  const refreshMeetingSnapshot = useCallback(async () => {
    try {
      const res = await fetch(`/api/meetings/${meeting.id}`, {
        headers: guestToken ? { "x-meeting-guest-token": guestToken } : undefined,
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: {
          meeting?: MeetingSummaryDTO;
          participants?: MeetingParticipantDTO[];
          breakoutRooms?: MeetingBreakoutRoomDTO[];
          polls?: MeetingPollDTO[];
          qaItems?: MeetingQaItemDTO[];
        };
      };
      if (json.data?.meeting) setMeeting(json.data.meeting);
      if (json.data?.participants) setParticipants(json.data.participants);
      if (json.data?.breakoutRooms) setBreakoutRooms(json.data.breakoutRooms);
      if (json.data?.polls) setPolls(json.data.polls);
      if (json.data?.qaItems) setQaItems(json.data.qaItems);
    } catch {
      // ignore
    }
  }, [guestToken, meeting.id]);

  // Late-join notice if capture is already active when entering!
  useEffect(() => {
    if (
      initialCaptureState.recordingActive ||
      initialCaptureState.transcribingActive
    ) {
      toast.warning(
        `Notice: This meeting is currently being ${[
          initialCaptureState.recordingActive ? "recorded" : "",
          initialCaptureState.transcribingActive ? "transcribed" : "",
        ]
          .filter(Boolean)
          .join(" and ")}.`,
        { duration: 8000 }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  }, []);

  // Dual-track PeerConnection: transceiver 0 = audio, 1 = camera video, 2 = screen video, 3 = screen audio
  const ensurePeer = useCallback(
    (remote: LivePeerDTO): RemotePeerRuntime => {
      const existing = peersRef.current.get(remote.peerId);
      if (existing) {
        setRemotePeers((prev) => ({
          ...prev,
          [remote.peerId]: {
            peer: remote,
            cameraStream:
              prev[remote.peerId]?.cameraStream ?? existing.cameraStream,
            screenStream:
              prev[remote.peerId]?.screenStream ?? existing.screenStream,
            connectionState: existing.pc.connectionState,
          },
        }));
        return existing;
      }

      const pc = new RTCPeerConnection({ iceServers });
      // Deterministic initiator/responder eliminates dual-offer SDP glare & mismatched transceivers
      const isInitiator = peerId > remote.peerId;
      const cameraStream = new MediaStream();
      const screenStream = new MediaStream();

      const rt: RemotePeerRuntime = {
        pc,
        isInitiator,
        makingOffer: false,
        ignoreOffer: false,
        pendingIce: [],
        cameraStream,
        screenStream,
        audioSender: null,
        cameraSender: null,
        screenSender: null,
        screenAudioSender: null,
        signalQueue: Promise.resolve(),
        disconnectTimer: null,
      };
      peersRef.current.set(remote.peerId, rt);

      setRemotePeers((prev) => ({
        ...prev,
        [remote.peerId]: {
          peer: remote,
          cameraStream,
          screenStream,
          connectionState: pc.connectionState,
        },
      }));

      const publishStreams = () => {
        rt.cameraStream = new MediaStream(rt.cameraStream.getTracks());
        rt.screenStream = new MediaStream(rt.screenStream.getTracks());
        setRemotePeers((prev) => {
          const cur = prev[remote.peerId];
          if (!cur) return prev;
          return {
            ...prev,
            [remote.peerId]: {
              ...cur,
              cameraStream: rt.cameraStream,
              screenStream: rt.screenStream,
            },
          };
        });
      };

      const upsertTrack = (target: MediaStream, track: MediaStreamTrack) => {
        for (const existingTrack of target.getTracks()) {
          if (existingTrack.kind === track.kind && existingTrack.id !== track.id) {
            target.removeTrack(existingTrack);
          }
        }
        if (!target.getTrackById(track.id)) {
          target.addTrack(track);
        }
      };

      pc.ontrack = (event) => {
        const transceivers = pc.getTransceivers();
        const videoTransceivers = transceivers.filter(
          (t) => t.receiver.track?.kind === "video"
        );
        const audioTransceivers = transceivers.filter(
          (t) => t.receiver.track?.kind === "audio"
        );
        const isSecondVideo =
          event.track.kind === "video" &&
          videoTransceivers.length >= 2 &&
          event.transceiver === videoTransceivers[1];
        const isSecondAudio =
          event.track.kind === "audio" &&
          audioTransceivers.length >= 2 &&
          event.transceiver === audioTransceivers[1];

        if (isSecondVideo || isSecondAudio) {
          upsertTrack(rt.screenStream, event.track);
        } else {
          upsertTrack(rt.cameraStream, event.track);
        }
        event.track.onunmute = () => {
          publishStreams();
        };
        publishStreams();
      };

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          void postSignal({
            action: "signal",
            fromPeerId: peerId,
            toPeerId: remote.peerId,
            signalType: "ice",
            payload: e.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        setRemotePeers((prev) => {
          const cur = prev[remote.peerId];
          if (!cur) return prev;
          return {
            ...prev,
            [remote.peerId]: { ...cur, connectionState: pc.connectionState },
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
              void postSignal({
                action: "signal",
                fromPeerId: peerId,
                toPeerId: remote.peerId,
                signalType: "offer",
                payload: pc.localDescription.toJSON(),
              });
            }
          } catch {
            // ignore transient negotiation errors during teardown
          } finally {
            rt.makingOffer = false;
          }
        };

        const camAudio = cameraStreamRef.current?.getAudioTracks()[0] ?? null;
        const camVideo = cameraStreamRef.current?.getVideoTracks()[0] ?? null;
        const scrVideo = screenStreamRef.current?.getVideoTracks()[0] ?? null;
        const scrAudio = screenStreamRef.current?.getAudioTracks()[0] ?? null;

        rt.audioSender = (
          camAudio
            ? pc.addTransceiver(camAudio, { direction: "sendrecv" })
            : pc.addTransceiver("audio", { direction: "sendrecv" })
        ).sender;

        rt.cameraSender = (
          camVideo
            ? pc.addTransceiver(camVideo, { direction: "sendrecv" })
            : pc.addTransceiver("video", { direction: "sendrecv" })
        ).sender;

        rt.screenSender = (
          scrVideo
            ? pc.addTransceiver(scrVideo, { direction: "sendrecv" })
            : pc.addTransceiver("video", { direction: "sendrecv" })
        ).sender;

        rt.screenAudioSender = (
          scrAudio
            ? pc.addTransceiver(scrAudio, { direction: "sendrecv" })
            : pc.addTransceiver("audio", { direction: "sendrecv" })
        ).sender;

        if (camVideo) void applyMeetingVideoQuality(rt.cameraSender, false);
        if (scrVideo) void applyMeetingVideoQuality(rt.screenSender, true);
      }

      return rt;
    },
    [iceServers, peerId, postSignal]
  );

  const handleSignal = useCallback(
    (
      fromPeerId: string,
      signalType: "offer" | "answer" | "ice",
      payload: unknown
    ) => {
      let rt = peersRef.current.get(fromPeerId);
      if (!rt) {
        rt = ensurePeer({
          peerId: fromPeerId,
          participantId: fromPeerId,
          userId: null,
          displayName: "Participant",
          avatarUrl: null,
          role: "PARTICIPANT",
          isCompanion: false,
          breakoutRoomId: myPart.breakoutRoomId,
          micOn: true,
          camOn: true,
          screenOn: false,
          speaking: false,
          handRaisedAt: null,
          joinedAt: new Date().toISOString(),
        });
      }

      const targetRt = rt;
      targetRt.signalQueue = targetRt.signalQueue.then(async () => {
        const { pc } = targetRt;
        if (pc.signalingState === "closed") return;
        const polite = peerId < fromPeerId;

        try {
          if (signalType === "offer" || signalType === "answer") {
            const desc = payload as RTCSessionDescriptionInit;
            const collision =
              desc.type === "offer" &&
              (targetRt.makingOffer || pc.signalingState !== "stable");
            targetRt.ignoreOffer = !polite && collision;
            if (targetRt.ignoreOffer) return;

            await pc.setRemoteDescription(desc);

            // On responder receiving an offer, bind local audio/camera/screen/screenAudio tracks
            // onto the exact remote-created transceivers so both sides share identical m-lines
            if (desc.type === "offer") {
              const transceivers = pc.getTransceivers();
              const audioTrs = transceivers.filter(
                (t) =>
                  t.receiver.track?.kind === "audio" ||
                  t.sender.track?.kind === "audio"
              );
              const videoTrs = transceivers.filter(
                (t) =>
                  t.receiver.track?.kind === "video" ||
                  t.sender.track?.kind === "video"
              );

              const camAudio = cameraStreamRef.current?.getAudioTracks()[0] ?? null;
              const camVideo = cameraStreamRef.current?.getVideoTracks()[0] ?? null;
              const scrVideo = screenStreamRef.current?.getVideoTracks()[0] ?? null;
              const scrAudio = screenStreamRef.current?.getAudioTracks()[0] ?? null;

              if (audioTrs[0]) {
                audioTrs[0].direction = "sendrecv";
                targetRt.audioSender = audioTrs[0].sender;
                if (camAudio && audioTrs[0].sender.track !== camAudio) {
                  await audioTrs[0].sender.replaceTrack(camAudio).catch(() => {});
                }
              }
              if (audioTrs[1]) {
                audioTrs[1].direction = "sendrecv";
                targetRt.screenAudioSender = audioTrs[1].sender;
                if (scrAudio && audioTrs[1].sender.track !== scrAudio) {
                  await audioTrs[1].sender.replaceTrack(scrAudio).catch(() => {});
                }
              }
              if (videoTrs[0]) {
                videoTrs[0].direction = "sendrecv";
                targetRt.cameraSender = videoTrs[0].sender;
                if (camVideo && videoTrs[0].sender.track !== camVideo) {
                  await videoTrs[0].sender.replaceTrack(camVideo).catch(() => {});
                  await applyMeetingVideoQuality(videoTrs[0].sender, false);
                }
              }
              if (videoTrs[1]) {
                videoTrs[1].direction = "sendrecv";
                targetRt.screenSender = videoTrs[1].sender;
                if (scrVideo && videoTrs[1].sender.track !== scrVideo) {
                  await videoTrs[1].sender.replaceTrack(scrVideo).catch(() => {});
                  await applyMeetingVideoQuality(videoTrs[1].sender, true);
                }
              }

              await pc.setLocalDescription();
              if (pc.localDescription) {
                void postSignal({
                  action: "signal",
                  fromPeerId: peerId,
                  toPeerId: fromPeerId,
                  signalType: "answer",
                  payload: pc.localDescription.toJSON(),
                });
              }
            }

            if (targetRt.pendingIce.length > 0) {
              const q = [...targetRt.pendingIce];
              targetRt.pendingIce = [];
              for (const c of q) await pc.addIceCandidate(c).catch(() => {});
            }
          } else if (signalType === "ice") {
            const cand = payload as RTCIceCandidateInit;
            if (pc.remoteDescription) {
              await pc.addIceCandidate(cand).catch(() => {});
            } else {
              targetRt.pendingIce.push(cand);
            }
          }
        } catch {
          // ignore stale packets
        }
      });
    },
    [ensurePeer, myPart.breakoutRoomId, peerId, postSignal]
  );

  const syncSender = useCallback(
    async (
      slot: "audio" | "camera" | "screen" | "screenAudio",
      track: MediaStreamTrack | null
    ) => {
      for (const rt of peersRef.current.values()) {
        const sender =
          slot === "audio"
            ? rt.audioSender
            : slot === "camera"
            ? rt.cameraSender
            : slot === "screen"
            ? rt.screenSender
            : rt.screenAudioSender;
        if (!sender) continue;
        const tr = rt.pc.getTransceivers().find((t) => t.sender === sender);
        if (tr && tr.direction !== "sendrecv") tr.direction = "sendrecv";
        await sender.replaceTrack(track).catch(() => {});
        if (track && (slot === "screen" || slot === "camera")) {
          await applyMeetingVideoQuality(sender, slot === "screen");
        }
      }
    },
    []
  );

  // Acquire initial camera/mic media on mount + establish initial peer mesh
  useEffect(() => {
    let alive = true;
    leftRef.current = false;

    const init = async () => {
      if (
        !joinOptions.isCompanion &&
        myPart.role !== "VIEW_ONLY" &&
        typeof navigator !== "undefined" &&
        navigator.mediaDevices?.getUserMedia
      ) {
        const wantAudio = joinOptions.micOn && myPart.canPublishAudio;
        const wantVideo =
          joinOptions.camOn &&
          !joinOptions.audioOnlyLowBandwidth &&
          myPart.canPublishVideo;

        if (wantAudio || wantVideo) {
          try {
            const s = await navigator.mediaDevices.getUserMedia({
              audio: wantAudio
                ? {
                    ...(joinOptions.audioDeviceId
                      ? { deviceId: { exact: joinOptions.audioDeviceId } }
                      : {}),
                    echoCancellation: joinOptions.echoCancellation,
                    noiseSuppression: joinOptions.noiseSuppression,
                    autoGainControl: true,
                  }
                : false,
              video: wantVideo
                ? {
                    ...(joinOptions.videoDeviceId
                      ? { deviceId: { exact: joinOptions.videoDeviceId } }
                      : {}),
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                  }
                : false,
            });
            if (!alive) {
              s.getTracks().forEach((t) => t.stop());
              return;
            }
            cameraStreamRef.current = s;
            setLocalCameraStream(s);
            setMicOn(s.getAudioTracks().length > 0);
            setCamOn(s.getVideoTracks().length > 0);
          } catch {
            setMicOn(false);
            setCamOn(false);
            toast.info("Joined in listen-only mode (media device unavailable).");
          }
        }
      }

      if (!alive) return;
      mediaReadyRef.current = true;
      void playCallJoinedChime();
      for (const p of initialPeers) {
        if (p.peerId !== peerId) ensurePeer(p);
      }
      if (earlySignalsRef.current.length > 0) {
        const queued = [...earlySignalsRef.current];
        earlySignalsRef.current = [];
        for (const sig of queued) {
          handleSignal(sig.fromPeerId, sig.signalType, sig.payload);
        }
      }

      if (navigator.mediaDevices?.enumerateDevices) {
        const devs = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (alive) {
          setAudioInputs(devs.filter((d) => d.kind === "audioinput"));
          setVideoInputs(devs.filter((d) => d.kind === "videoinput"));
        }
      }
    };

    void init();

    const heartbeat = setInterval(() => {
      if (!leftRef.current) {
        void postSignal({ action: "heartbeat", peerId });
      }
    }, 15_000);

    const onPageHide = () => {
      if (leftRef.current) return;
      leftRef.current = true;
      if (navigator.sendBeacon) {
        navigator.sendBeacon(
          `/api/meetings/${meeting.id}/signal`,
          new Blob([JSON.stringify({ action: "leave", peerId })], {
            type: "application/json",
          })
        );
      }
    };
    window.addEventListener("pagehide", onPageHide);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        // Recover cleanly after browser backgrounding without duplicating participants or causing glare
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
      alive = false;
      clearInterval(heartbeat);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      for (const id of Array.from(peersRef.current.keys())) closePeer(id);
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // SSE Realtime Event Stream
  useEffect(() => {
    const qs = new URLSearchParams({ peerId });
    if (guestToken) qs.set("guestToken", guestToken);
    const es = new EventSource(`/api/meetings/${meeting.id}/stream?${qs.toString()}`);

    es.addEventListener("meeting", (e) => {
      let ev: MeetingRealtimeEvent;
      try {
        ev = JSON.parse((e as MessageEvent).data) as MeetingRealtimeEvent;
      } catch {
        return;
      }

      switch (ev.kind) {
        case "meeting-updated":
          setMeeting((prev) => ({ ...prev, ...ev.patch }));
          if (ev.patch.spotlightPeerId !== undefined) {
            setPinnedTileId(
              ev.patch.spotlightPeerId ? `cam:${ev.patch.spotlightPeerId}` : null
            );
          }
          break;
        case "meeting-ended":
          toast.info(`Meeting ended by ${ev.endedBy}`);
          void playCallEndedChime();
          leftRef.current = true;
          onLeft(true);
          break;
        case "participant-waiting":
          setParticipants((prev) => [
            ev.participant,
            ...prev.filter((p) => p.id !== ev.participant.id),
          ]);
          if (isHost) {
            toast(`${ev.participant.displayName} is waiting to join`, {
              action: {
                label: "Admit",
                onClick: () => {
                  void fetch(`/api/meetings/${meeting.id}/moderation`, {
                    method: "POST",
                    headers: apiHeaders,
                    body: JSON.stringify({
                      action: "admit",
                      participantId: ev.participant.id,
                    }),
                  });
                },
              },
            });
          }
          break;
        case "participant-updated":
          setParticipants((prev) => [
            ...prev.filter((p) => p.id !== ev.participant.id),
            ev.participant,
          ]);
          if (ev.participant.id === myPart.id) {
            const roomChanged =
              (ev.participant.breakoutRoomId ?? null) !==
              (myPart.breakoutRoomId ?? null);
            setMyPart(ev.participant);
            if (roomChanged) {
              toast.info(
                ev.participant.breakoutRoomId
                  ? "Moved to a breakout room"
                  : "Returned to the main room"
              );
              // Close peers from the previous room; peers in the new room will renegotiate
              for (const id of Array.from(peersRef.current.keys())) closePeer(id);
            }
          }
          break;
        case "participant-removed":
          setParticipants((prev) =>
            prev.filter((p) => p.id !== ev.participantId)
          );
          if (ev.participantId === myPart.id) {
            toast.error("You were removed from this meeting by the host.");
            leftRef.current = true;
            onLeft(false);
          }
          break;
        case "peer-joined":
          if (ev.peer.peerId === peerId) break;
          if ((ev.peer.breakoutRoomId ?? null) === (myPart.breakoutRoomId ?? null)) {
            ensurePeer(ev.peer);
            void playCallJoinedChime();
            toast.info(`${ev.peer.displayName} joined`, { duration: 2500 });
          }
          break;
        case "peer-left":
          closePeer(ev.peerId);
          break;
        case "peer-updated":
          if (ev.peer.peerId === peerId) break;
          setRemotePeers((prev) => {
            const cur = prev[ev.peer.peerId];
            if (!cur) return prev;
            return {
              ...prev,
              [ev.peer.peerId]: { ...cur, peer: ev.peer },
            };
          });
          break;
        case "signal":
          if (ev.toPeerId === peerId) {
            if (!mediaReadyRef.current) {
              earlySignalsRef.current.push({
                fromPeerId: ev.fromPeerId,
                signalType: ev.signalType,
                payload: ev.payload,
              });
            } else {
              handleSignal(ev.fromPeerId, ev.signalType, ev.payload);
            }
          }
          break;
        case "force-mute":
          if (
            ev.targetParticipantId === "all" ||
            ev.targetParticipantId === myPart.id
          ) {
            if (isHost && ev.targetParticipantId === "all") break;
            if (ev.media === "audio") {
              cameraStreamRef.current
                ?.getAudioTracks()
                .forEach((t) => (t.enabled = false));
              setMicOn(false);
              toast.warning(`Your microphone was muted by ${ev.byName}`);
            } else if (ev.media === "video") {
              cameraStreamRef.current
                ?.getVideoTracks()
                .forEach((t) => (t.enabled = false));
              setCamOn(false);
              toast.warning(`Your camera was turned off by ${ev.byName}`);
            } else if (ev.media === "screen") {
              screenStreamRef.current?.getTracks().forEach((t) => t.stop());
              screenStreamRef.current = null;
              setLocalScreenStream(null);
              setScreenOn(false);
              void syncSender("screen", null);
              toast.warning(`Your presentation was stopped by ${ev.byName}`);
            }
          }
          break;
        case "chat-message":
          setChatMessages((prev) =>
            prev.some((m) => m.id === ev.message.id)
              ? prev
              : [...prev, ev.message]
          );
          break;
        case "reaction":
          setFloatingReactions((prev) => [
            ...prev.slice(-10),
            { id: ev.id, emoji: ev.emoji, senderName: ev.senderName },
          ]);
          setTimeout(() => {
            setFloatingReactions((prev) => prev.filter((r) => r.id !== ev.id));
          }, 3200);
          break;
        case "poll-updated":
          setPolls((prev) => [
            ev.poll,
            ...prev.filter((p) => p.id !== ev.poll.id),
          ]);
          break;
        case "qa-updated":
          setQaItems((prev) => [
            ev.item,
            ...prev.filter((q) => q.id !== ev.item.id),
          ]);
          break;
        case "breakouts-updated":
          setBreakoutRooms(ev.rooms);
          if (ev.announcement) {
            toast.info(ev.announcement, { duration: 6000 });
          }
          break;
        case "caption":
          setLiveCaptions((prev) => [...prev.slice(-5), ev.segment]);
          break;
        case "capture-status":
          setCaptureState({
            recordingActive: ev.recordingActive,
            recordingId: ev.recordingId ?? null,
            transcribingActive: ev.transcribingActive,
          });
          if (ev.broadcastStatus) {
            setMeeting((prev) => ({
              ...prev,
              broadcastStatus: ev.broadcastStatus!,
            }));
          }
          if (ev.recordingActive) {
            toast.warning(`${ev.actorName} started recording this meeting.`);
          } else if (ev.transcribingActive) {
            toast.info(`${ev.actorName} enabled saved transcription.`);
          }
          break;
        case "annotation":
          if (ev.action === "clear") setAnnotations([]);
          else if (ev.stroke) setAnnotations((prev) => [...prev, ev.stroke!]);
          break;
      }
    });

    return () => {
      es.close();
    };
  }, [
    apiHeaders,
    closePeer,
    ensurePeer,
    guestToken,
    handleSignal,
    isHost,
    meeting.id,
    myPart.breakoutRoomId,
    myPart.id,
    onLeft,
    peerId,
    syncSender,
  ]);

  // Call clock
  useEffect(() => {
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Browser Web Speech API live captions (runs when user enables CC OR host enables saved transcription)
  useEffect(() => {
    if (!captionsOn && !captureState.transcribingActive) return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((e: { results: { isFinal: boolean; 0: { transcript: string } }[] }) => void) | null;
      onerror: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = captionLang;

    rec.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      if (!last?.isFinal) return;
      const text = last[0]?.transcript?.trim();
      if (!text || !micOn) return;
      void postSignal({
        action: "caption",
        text,
        language: captionLang.split("-")[0],
        saveTranscript: captureState.transcribingActive,
      });
    };
    rec.onerror = () => {};

    try {
      rec.start();
    } catch {
      // ignore if already running or blocked
    }
    return () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [captionLang, captionsOn, captureState.transcribingActive, micOn, postSignal]);

  const toggleMic = useCallback(async () => {
    if (joinOptions.isCompanion) {
      toast.info("Microphone is disabled in Companion mode to prevent audio feedback.");
      return;
    }
    if (!isHost && (!meeting.allowMic || !myPart.canPublishAudio || myPart.role === "VIEW_ONLY")) {
      toast.error("Host has disabled microphone publishing.");
      return;
    }
    const track = cameraStreamRef.current?.getAudioTracks()[0];
    if (track && track.readyState === "live") {
      const next = !micOn;
      track.enabled = next;
      setMicOn(next);
      void postSignal({ action: "media-state", peerId, micOn: next });
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(selectedAudioId ? { deviceId: { exact: selectedAudioId } } : {}),
          echoCancellation: joinOptions.echoCancellation,
          noiseSuppression: joinOptions.noiseSuppression,
        },
      });
      const newTrack = s.getAudioTracks()[0];
      if (!newTrack) return;
      if (!cameraStreamRef.current) cameraStreamRef.current = new MediaStream([newTrack]);
      else cameraStreamRef.current.addTrack(newTrack);
      setLocalCameraStream(new MediaStream(cameraStreamRef.current.getTracks()));
      await syncSender("audio", newTrack);
      setMicOn(true);
      void postSignal({ action: "media-state", peerId, micOn: true });
    } catch {
      toast.error("Microphone access denied.");
    }
  }, [
    isHost,
    joinOptions.echoCancellation,
    joinOptions.isCompanion,
    joinOptions.noiseSuppression,
    meeting.allowMic,
    micOn,
    myPart.canPublishAudio,
    myPart.role,
    peerId,
    postSignal,
    selectedAudioId,
    syncSender,
  ]);

  const toggleCam = useCallback(async () => {
    if (joinOptions.isCompanion) {
      toast.info("Camera is disabled in Companion mode.");
      return;
    }
    if (!isHost && (!meeting.allowCamera || !myPart.canPublishVideo || myPart.role === "VIEW_ONLY")) {
      toast.error("Host has disabled camera publishing.");
      return;
    }
    if (lowBandwidth) {
      setLowBandwidth(false);
    }
    const track = cameraStreamRef.current?.getVideoTracks()[0];
    if (track && track.readyState === "live") {
      const next = !camOn;
      track.enabled = next;
      setCamOn(next);
      setLocalCameraStream(
        cameraStreamRef.current
          ? new MediaStream(cameraStreamRef.current.getTracks())
          : null
      );
      void postSignal({ action: "media-state", peerId, camOn: next });
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: {
          ...(selectedVideoId ? { deviceId: { exact: selectedVideoId } } : {}),
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      const newTrack = s.getVideoTracks()[0];
      if (!newTrack) return;
      if (!cameraStreamRef.current) cameraStreamRef.current = new MediaStream([newTrack]);
      else cameraStreamRef.current.addTrack(newTrack);
      setLocalCameraStream(new MediaStream(cameraStreamRef.current.getTracks()));
      await syncSender("camera", newTrack);
      setCamOn(true);
      void postSignal({ action: "media-state", peerId, camOn: true });
    } catch {
      toast.error("Camera unavailable or permission denied.");
    }
  }, [
    camOn,
    facingMode,
    isHost,
    joinOptions.isCompanion,
    lowBandwidth,
    meeting.allowCamera,
    myPart.canPublishVideo,
    myPart.role,
    peerId,
    postSignal,
    selectedVideoId,
    syncSender,
  ]);

  const stopScreenShare = useCallback(async () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setLocalScreenStream(null);
    setScreenOn(false);
    await syncSender("screen", null);
    await syncSender("screenAudio", null);
    void postSignal({ action: "media-state", peerId, screenOn: false });
  }, [peerId, postSignal, syncSender]);

  const toggleScreenShare = useCallback(async () => {
    if (screenOn) {
      await stopScreenShare();
      return;
    }
    if (!isHost && (!meeting.allowScreenShare || !myPart.canShareScreen || myPart.role === "VIEW_ONLY")) {
      toast.error("Host has disabled screen sharing.");
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error("Screen sharing is not supported in this browser (mobile Safari/Firefox limitation).");
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1920, max: 1920 },
          height: { ideal: 1080, max: 1080 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: true, // Browser exposes tab/system audio where supported
      });
      const vTrack = display.getVideoTracks()[0];
      const aTrack = display.getAudioTracks()[0] ?? null;
      if (!vTrack) return;
      if ("contentHint" in vTrack) {
        vTrack.contentHint = "detail";
      }
      screenStreamRef.current = display;
      setLocalScreenStream(display);
      setScreenOn(true);
      vTrack.onended = () => {
        void stopScreenShare();
      };
      await syncSender("screen", vTrack);
      if (aTrack) await syncSender("screenAudio", aTrack);
      void postSignal({ action: "media-state", peerId, screenOn: true });
    } catch {
      // user dismissed picker
    }
  }, [
    isHost,
    meeting.allowScreenShare,
    myPart.canShareScreen,
    myPart.role,
    peerId,
    postSignal,
    screenOn,
    stopScreenShare,
    syncSender,
  ]);

  const switchDeviceMidCall = async (kind: "audio" | "video", deviceId: string) => {
    try {
      if (kind === "audio") {
        setSelectedAudioId(deviceId);
        const s = await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: { exact: deviceId } },
        });
        const newTrack = s.getAudioTracks()[0];
        if (!newTrack) return;
        cameraStreamRef.current?.getAudioTracks().forEach((t) => {
          t.stop();
          cameraStreamRef.current?.removeTrack(t);
        });
        if (!cameraStreamRef.current) cameraStreamRef.current = new MediaStream([newTrack]);
        else cameraStreamRef.current.addTrack(newTrack);
        await syncSender("audio", newTrack);
        toast.success("Switched microphone");
      } else {
        setSelectedVideoId(deviceId);
        const s = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: deviceId } },
        });
        const newTrack = s.getVideoTracks()[0];
        if (!newTrack) return;
        cameraStreamRef.current?.getVideoTracks().forEach((t) => {
          t.stop();
          cameraStreamRef.current?.removeTrack(t);
        });
        if (!cameraStreamRef.current) cameraStreamRef.current = new MediaStream([newTrack]);
        else cameraStreamRef.current.addTrack(newTrack);
        setLocalCameraStream(new MediaStream(cameraStreamRef.current.getTracks()));
        await syncSender("camera", newTrack);
        toast.success("Switched camera");
      }
    } catch {
      toast.error("Could not switch media device");
    }
  };

  const flipMobileCamera = async () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: next } },
      });
      const newTrack = s.getVideoTracks()[0];
      if (!newTrack) return;
      cameraStreamRef.current?.getVideoTracks().forEach((t) => {
        t.stop();
        cameraStreamRef.current?.removeTrack(t);
      });
      if (!cameraStreamRef.current) cameraStreamRef.current = new MediaStream([newTrack]);
      else cameraStreamRef.current.addTrack(newTrack);
      setLocalCameraStream(new MediaStream(cameraStreamRef.current.getTracks()));
      await syncSender("camera", newTrack);
    } catch {
      toast.info("Only one camera is available on this device.");
    }
  };

  const toggleRecording = async () => {
    if (!isHost) return;
    if (meeting.encryptionMode === "E2EE") {
      toast.error("Recording is disabled in End-to-End Encrypted rooms.");
      return;
    }

    if (captureState.recordingActive) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      } else {
        await fetch(`/api/meetings/${meeting.id}/recordings`, {
          method: "POST",
          headers: apiHeaders,
          body: JSON.stringify({
            action: "stop",
            recordingId: activeRecordingIdRef.current,
          }),
        });
      }
      return;
    }

    const res = await fetch(`/api/meetings/${meeting.id}/recordings`, {
      method: "POST",
      headers: apiHeaders,
      body: JSON.stringify({ action: "start" }),
    });
    const json = (await res.json()) as {
      data?: { id: string };
      mode?: "cloud" | "local";
      error?: string;
    };
    if (!res.ok || !json.data) {
      toast.error(json.error || "Could not start recording");
      return;
    }
    activeRecordingIdRef.current = json.data.id;

    if (json.mode === "local" && typeof MediaRecorder !== "undefined") {
      const tracks: MediaStreamTrack[] = [];
      const activeVid =
        screenStreamRef.current?.getVideoTracks()[0] ||
        cameraStreamRef.current?.getVideoTracks()[0];
      const activeAud = cameraStreamRef.current?.getAudioTracks()[0];
      if (activeVid) tracks.push(activeVid);
      if (activeAud) tracks.push(activeAud);
      if (tracks.length === 0) {
        toast.info("Recording started (enable mic/camera or screen to capture local media).");
        return;
      }
      const stream = new MediaStream(tracks);
      recordedChunksRef.current = [];
      recordingStartRef.current = Date.now();
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        const blob = new Blob(recordedChunksRef.current, {
          type: mr.mimeType || "video/webm",
        });
        const dur = Math.max(
          1,
          Math.round((Date.now() - recordingStartRef.current) / 1000)
        );
        const fd = new FormData();
        fd.append("file", blob, `${meeting.code}.webm`);
        if (activeRecordingIdRef.current) {
          fd.append("recordingId", activeRecordingIdRef.current);
        }
        fd.append("durationSec", String(dur));
        const up = await fetch(`/api/meetings/${meeting.id}/recordings`, {
          method: "POST",
          body: fd,
        });
        if (up.ok) {
          toast.success("Recording saved to meeting summary");
        } else {
          toast.error("Failed to save local recording");
        }
      };
      mr.start(1000);
      mediaRecorderRef.current = mr;
    }
  };

  const toggleSavedTranscription = async () => {
    if (!isHost) return;
    if (meeting.encryptionMode === "E2EE") {
      toast.error("Saved transcription is disabled in E2EE rooms.");
      return;
    }
    await fetch(`/api/meetings/${meeting.id}/recordings`, {
      method: "POST",
      headers: apiHeaders,
      body: JSON.stringify({
        action: "toggle-transcription",
        enabled: !captureState.transcribingActive,
      }),
    });
  };

  const toggleHand = async () => {
    const next = !handRaised;
    setHandRaised(next);
    await postSignal({ action: "hand", peerId, raised: next });
  };

  const handleLeave = async (endForAll = false) => {
    if (leftRef.current) return;
    leftRef.current = true;
    void playCallEndedChime();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (endForAll && isHost) {
      await fetch(`/api/meetings/${meeting.id}/moderation`, {
        method: "POST",
        headers: apiHeaders,
        body: JSON.stringify({ action: "end-for-all" }),
      });
    } else {
      await postSignal({ action: "leave", peerId });
    }
    onLeft(endForAll);
  };

  // Keyboard shortcuts + Push-to-Talk (Space when muted)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        void toggleMic();
      } else if (e.key === "v" || e.key === "V") {
        e.preventDefault();
        void toggleCam();
      } else if (e.key === "h" || e.key === "H") {
        e.preventDefault();
        void toggleHand();
      } else if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        setCaptionsOn((v) => !v);
      } else if (e.key === "?" && e.shiftKey) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.code === "Space" && !e.repeat && !micOn && !joinOptions.isCompanion) {
        e.preventDefault();
        pushToTalkActiveRef.current = true;
        void toggleMic();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" && pushToTalkActiveRef.current) {
        pushToTalkActiveRef.current = false;
        void toggleMic();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [joinOptions.isCompanion, micOn, toggleCam, toggleMic]);

  // Build unified tiles list: separate camera tiles AND presentation tiles!
  const allTiles = useMemo<StageTile[]>(() => {
    const list: StageTile[] = [];
    if (!hideSelfView) {
      list.push({
        id: `cam:${peerId}`,
        peerId,
        kind: "camera",
        name: myPart.displayName,
        avatarUrl: myPart.avatarUrl,
        seed: myPart.userId ?? myPart.id,
        stream: lowBandwidth ? null : localCameraStream,
        micOn,
        camOn: !lowBandwidth && camOn,
        screenOn,
        speaking: false,
        handRaised,
        isLocal: true,
        role: myPart.role,
      });
    }
    if (screenOn && localScreenStream) {
      list.push({
        id: `scr:${peerId}`,
        peerId,
        kind: "presentation",
        name: myPart.displayName,
        avatarUrl: myPart.avatarUrl,
        seed: myPart.userId ?? myPart.id,
        stream: localScreenStream,
        micOn,
        camOn: false,
        screenOn: true,
        speaking: false,
        handRaised: false,
        isLocal: true,
        role: myPart.role,
      });
    }

    for (const rv of Object.values(remotePeers)) {
      list.push({
        id: `cam:${rv.peer.peerId}`,
        peerId: rv.peer.peerId,
        kind: "camera",
        name: rv.peer.displayName,
        avatarUrl: rv.peer.avatarUrl,
        seed: rv.peer.userId ?? rv.peer.participantId,
        stream: lowBandwidth ? null : rv.cameraStream,
        micOn: rv.peer.micOn,
        camOn: !lowBandwidth && rv.peer.camOn,
        screenOn: rv.peer.screenOn,
        speaking: rv.peer.speaking,
        handRaised: Boolean(rv.peer.handRaisedAt),
        isLocal: false,
        role: rv.peer.role,
        connectionState: rv.connectionState,
      });

      if (rv.peer.screenOn && rv.screenStream) {
        list.push({
          id: `scr:${rv.peer.peerId}`,
          peerId: rv.peer.peerId,
          kind: "presentation",
          name: rv.peer.displayName,
          avatarUrl: rv.peer.avatarUrl,
          seed: rv.peer.userId ?? rv.peer.participantId,
          stream: rv.screenStream,
          micOn: rv.peer.micOn,
          camOn: false,
          screenOn: true,
          speaking: false,
          handRaised: false,
          isLocal: false,
          role: rv.peer.role,
          connectionState: rv.connectionState,
        });
      }
    }
    return list;
  }, [
    camOn,
    handRaised,
    hideSelfView,
    localCameraStream,
    localScreenStream,
    lowBandwidth,
    micOn,
    myPart.avatarUrl,
    myPart.displayName,
    myPart.id,
    myPart.role,
    myPart.userId,
    peerId,
    remotePeers,
    screenOn,
  ]);

  const presentationTile = allTiles.find((t) => t.kind === "presentation") ?? null;
  const activeSpeakerTile =
    allTiles.find((t) => !t.isLocal && t.speaking) ??
    allTiles.find((t) => !t.isLocal) ??
    null;

  const spotlightTile = useMemo(() => {
    if (allTiles.length <= 1) return null;
    if (layoutMode === "grid") return null;
    if (pinnedTileId) {
      return allTiles.find((t) => t.id === pinnedTileId) ?? null;
    }
    if (presentationTile) return presentationTile;
    if (layoutMode === "speaker" && activeSpeakerTile) return activeSpeakerTile;
    return null;
  }, [activeSpeakerTile, allTiles, layoutMode, pinnedTileId, presentationTile]);

  const filmstripTiles = spotlightTile
    ? allTiles.filter((t) => t.id !== spotlightTile.id)
    : [];

  const waitingCount = participants.filter((p) => p.status === "WAITING").length;
  const admittedCount = Math.max(
    1,
    1 + Object.keys(remotePeers).length
  );

  const canChat =
    isHost ||
    (meeting.allowChat &&
      myPart.canChat &&
      myPart.role !== "VIEW_ONLY" &&
      (myPart.role !== "GUEST" || meeting.allowGuestChat));

  return (
    <div
      role="application"
      aria-label={`Taskquay Meeting: ${meeting.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#0B0C10] text-white"
    >
      {/* Top Persistent Capture / E2EE / Broadcast / Breakout Status Strip */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-[#0F1116] px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-xs font-semibold text-[#F4F6FA] sm:text-sm">
            {meeting.title}
          </span>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard
                .writeText(`${window.location.origin}/meet/${meeting.code}`)
                .catch(() => {});
              setCopiedLink(true);
              toast.success("Meeting link copied");
              setTimeout(() => setCopiedLink(false), 1800);
            }}
            className="hidden items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-0.5 font-mono text-[11px] text-[#A0A7B4] hover:bg-white/[0.12] hover:text-white sm:inline-flex"
          >
            {meeting.code}
            {copiedLink ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>
          {meeting.encryptionMode === "E2EE" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E29763]/20 px-2 py-0.5 text-[10.5px] font-semibold text-[#F4C29D]">
              <Lock className="h-3 w-3" />
              E2EE
            </span>
          )}
          {joinOptions.isCompanion && (
            <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-sky-300">
              Companion Mode
            </span>
          )}
          {myPart.breakoutRoomId && (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">
              Breakout:{" "}
              {breakoutRooms.find((b) => b.id === myPart.breakoutRoomId)?.name ??
                "Room"}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {captureState.recordingActive && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              REC
            </span>
          )}
          {captureState.transcribingActive && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
              Transcribing
            </span>
          )}
          {meeting.broadcastStatus === "LIVE" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              LIVE STREAM
            </span>
          )}
          {lowBandwidth && (
            <span className="rounded-full bg-white/[0.10] px-2 py-0.5 text-[10.5px] text-[#D5DAE4]">
              Audio-only
            </span>
          )}
          <span className="font-mono text-xs tabular-nums text-[#9CA3B2]">
            {formatTimer(elapsed)}
          </span>
        </div>
      </header>

      {/* Main Stage + Optional Side Panel */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="relative min-w-0 flex-1 overflow-hidden p-3 sm:p-4">
          {spotlightTile ? (
            <div className="flex h-full w-full flex-col gap-3 md:flex-row">
              <div className="relative min-h-0 flex-1">
                <StageVideoTile
                  tile={spotlightTile}
                  pinned
                  outputDeviceId={selectedOutputId}
                  muteSpeaker={joinOptions.isCompanion}
                  annotations={annotations}
                  annotating={annotating && spotlightTile.kind === "presentation"}
                  onAddStroke={(stroke) => {
                    void postSignal({
                      action: "annotation",
                      op: "stroke",
                      stroke,
                    });
                  }}
                  onTogglePin={() => {
                    setPinnedTileId(null);
                    setLayoutMode("grid");
                  }}
                />
                {spotlightTile.kind === "presentation" && (
                  <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] backdrop-blur-md">
                    <button
                      type="button"
                      onClick={() => setAnnotating((v) => !v)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium",
                        annotating
                          ? "bg-[#E29763] text-[#1A120C]"
                          : "text-white/90 hover:bg-white/[0.12]"
                      )}
                    >
                      <Pencil className="h-3 w-3" />
                      {annotating ? "Drawing on" : "Annotate"}
                    </button>
                    {annotations.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void postSignal({ action: "annotation", op: "clear" })
                        }
                        className="rounded-full px-2 py-0.5 text-white/75 hover:bg-white/[0.12]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>

              <aside className="flex shrink-0 gap-2.5 overflow-x-auto md:w-[232px] md:flex-col md:overflow-y-auto md:overflow-x-hidden lg:w-[268px]">
                {filmstripTiles.map((tile) => (
                  <div
                    key={tile.id}
                    className="aspect-video h-[112px] shrink-0 md:h-auto md:w-full"
                  >
                    <StageVideoTile
                      tile={tile}
                      compact
                      inFilmstrip
                      outputDeviceId={selectedOutputId}
                      muteSpeaker={joinOptions.isCompanion}
                      onTogglePin={() => {
                        setLayoutMode("auto");
                        setPinnedTileId(tile.id);
                      }}
                    />
                  </div>
                ))}
              </aside>
            </div>
          ) : allTiles.length === 1 ? (
            <div className="mx-auto flex h-full w-full max-w-5xl items-center justify-center">
              <div className="h-full max-h-[80vh] w-full">
                <StageVideoTile
                  tile={allTiles[0]}
                  outputDeviceId={selectedOutputId}
                  muteSpeaker={joinOptions.isCompanion}
                />
              </div>
            </div>
          ) : allTiles.length === 2 ? (
            <div className="grid h-full w-full grid-cols-1 gap-3 md:grid-cols-2">
              {allTiles.map((tile) => (
                <StageVideoTile
                  key={tile.id}
                  tile={tile}
                  outputDeviceId={selectedOutputId}
                  muteSpeaker={joinOptions.isCompanion}
                  onTogglePin={() => {
                    setLayoutMode("auto");
                    setPinnedTileId(tile.id);
                  }}
                />
              ))}
            </div>
          ) : allTiles.length === 3 ? (
            <div className="grid h-full w-full grid-cols-1 gap-3 sm:grid-cols-6 sm:grid-rows-2">
              <div className="sm:col-span-3">
                <StageVideoTile
                  tile={allTiles[0]}
                  outputDeviceId={selectedOutputId}
                  muteSpeaker={joinOptions.isCompanion}
                  onTogglePin={() => {
                    setLayoutMode("auto");
                    setPinnedTileId(allTiles[0].id);
                  }}
                />
              </div>
              <div className="sm:col-span-3">
                <StageVideoTile
                  tile={allTiles[1]}
                  outputDeviceId={selectedOutputId}
                  muteSpeaker={joinOptions.isCompanion}
                  onTogglePin={() => {
                    setLayoutMode("auto");
                    setPinnedTileId(allTiles[1].id);
                  }}
                />
              </div>
              <div className="sm:col-span-4 sm:col-start-2">
                <StageVideoTile
                  tile={allTiles[2]}
                  outputDeviceId={selectedOutputId}
                  muteSpeaker={joinOptions.isCompanion}
                  onTogglePin={() => {
                    setLayoutMode("auto");
                    setPinnedTileId(allTiles[2].id);
                  }}
                />
              </div>
            </div>
          ) : (
            <div
              className={cn(
                "grid h-full w-full auto-rows-fr gap-3",
                allTiles.length <= 4
                  ? "grid-cols-1 sm:grid-cols-2"
                  : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              )}
            >
              {allTiles.map((tile) => (
                <StageVideoTile
                  key={tile.id}
                  tile={tile}
                  outputDeviceId={selectedOutputId}
                  muteSpeaker={joinOptions.isCompanion}
                  onTogglePin={() => {
                    setLayoutMode("auto");
                    setPinnedTileId(tile.id);
                  }}
                />
              ))}
            </div>
          )}

          {/* Floating Emoji Reactions */}
          <div className="pointer-events-none absolute bottom-20 left-6 flex flex-col gap-2">
            {floatingReactions.map((r) => (
              <div
                key={r.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-sm backdrop-blur-md animate-bounce"
              >
                <span>{r.emoji}</span>
                <span className="text-[11px] text-white/80">{r.senderName}</span>
              </div>
            ))}
          </div>

          {/* Live Closed Captions Bar */}
          {captionsOn && liveCaptions.length > 0 && (
            <div
              aria-live="polite"
              className="pointer-events-none absolute bottom-4 left-1/2 w-[min(680px,92%)] -translate-x-1/2 rounded-2xl border border-white/[0.10] bg-black/80 px-4 py-2.5 text-center backdrop-blur-md"
            >
              {liveCaptions.slice(-2).map((seg) => (
                <p key={seg.id} className="text-xs leading-relaxed text-white sm:text-sm">
                  <span className="font-semibold text-[#E29763]">
                    {seg.speakerName}:{" "}
                  </span>
                  {seg.translatedText || seg.text}
                </p>
              ))}
            </div>
          )}

          {/* Mid-Call Device & Quality Popover */}
          {deviceMenuOpen && (
            <div className="absolute bottom-4 right-4 z-20 w-72 space-y-3 rounded-2xl border border-white/[0.12] bg-[#151821] p-4 text-xs shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Audio, Video & Quality</span>
                <button
                  type="button"
                  onClick={() => setDeviceMenuOpen(false)}
                  className="text-[#9CA3B2] hover:text-white"
                >
                  ✕
                </button>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#9CA3B2]">
                  Microphone
                </label>
                <select
                  value={selectedAudioId}
                  onChange={(e) => void switchDeviceMidCall("audio", e.target.value)}
                  className="h-8 w-full rounded-lg border border-white/[0.12] bg-black/40 px-2 text-xs text-white"
                >
                  {audioInputs.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Mic ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#9CA3B2]">
                  Camera
                </label>
                <select
                  value={selectedVideoId}
                  onChange={(e) => void switchDeviceMidCall("video", e.target.value)}
                  className="h-8 w-full rounded-lg border border-white/[0.12] bg-black/40 px-2 text-xs text-white"
                >
                  {videoInputs.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#9CA3B2]">
                  Caption language
                </label>
                <select
                  value={captionLang}
                  onChange={(e) => setCaptionLang(e.target.value)}
                  className="h-8 w-full rounded-lg border border-white/[0.12] bg-black/40 px-2 text-xs text-white"
                >
                  {CAPTION_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5 border-t border-white/[0.08] pt-2">
                <label className="flex items-center justify-between">
                  <span>Audio-only (low bandwidth)</span>
                  <input
                    type="checkbox"
                    checked={lowBandwidth}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setLowBandwidth(next);
                      if (next && camOn) void toggleCam();
                    }}
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span>Hide self-view</span>
                  <input
                    type="checkbox"
                    checked={hideSelfView}
                    onChange={(e) => setHideSelfView(e.target.checked)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void flipMobileCamera()}
                  className="mt-1 rounded-lg bg-white/[0.08] py-1.5 text-center font-medium hover:bg-white/[0.14]"
                >
                  Flip front / rear camera
                </button>
              </div>
            </div>
          )}

          {/* Keyboard Shortcuts Overlay */}
          {shortcutsOpen && (
            <div className="absolute bottom-4 left-4 z-20 w-64 space-y-1.5 rounded-2xl border border-white/[0.12] bg-[#151821] p-4 text-xs shadow-2xl">
              <div className="flex items-center justify-between pb-1">
                <span className="font-semibold">Keyboard shortcuts</span>
                <button type="button" onClick={() => setShortcutsOpen(false)}>
                  ✕
                </button>
              </div>
              <p className="flex justify-between"><span>Mute / unmute</span><kbd className="rounded bg-white/10 px-1.5">M</kbd></p>
              <p className="flex justify-between"><span>Camera on / off</span><kbd className="rounded bg-white/10 px-1.5">V</kbd></p>
              <p className="flex justify-between"><span>Raise / lower hand</span><kbd className="rounded bg-white/10 px-1.5">H</kbd></p>
              <p className="flex justify-between"><span>Live captions (CC)</span><kbd className="rounded bg-white/10 px-1.5">C</kbd></p>
              <p className="flex justify-between"><span>Push-to-talk (muted)</span><kbd className="rounded bg-white/10 px-1.5">Space</kbd></p>
            </div>
          )}
        </main>

        {/* Collapsible Side Panel */}
        <MeetingSidePanels
          tab={sideTab}
          onClose={() => setSideTab(null)}
          meeting={meeting}
          capabilities={capabilities}
          isHost={isHost}
          myParticipantId={myPart.id}
          myBreakoutRoomId={myPart.breakoutRoomId}
          canChat={canChat}
          participants={participants}
          chatMessages={chatMessages}
          polls={polls}
          qaItems={qaItems}
          breakoutRooms={breakoutRooms}
          guestToken={guestToken}
          onRefreshState={() => void refreshMeetingSnapshot()}
        />
      </div>

      {/* Google Meet-Style Bottom Control Bar */}
      <footer className="relative flex h-[76px] shrink-0 items-center justify-between gap-2 border-t border-white/[0.06] bg-[#0F1116] px-3 sm:px-5">
        {/* Left: Layout & Devices */}
        <div className="hidden items-center gap-1.5 md:flex">
          <button
            type="button"
            onClick={() =>
              setLayoutMode((prev) =>
                prev === "grid" ? "speaker" : prev === "speaker" ? "auto" : "grid"
              )
            }
            title="Cycle layout (Auto / Grid / Speaker)"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-medium text-[#D5DAE4] hover:bg-white/[0.12]"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span className="capitalize">{layoutMode}</span>
          </button>
          <button
            type="button"
            onClick={() => setDeviceMenuOpen((v) => !v)}
            title="Audio, video & quality settings"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-[#D5DAE4] hover:bg-white/[0.12]"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>

        {/* Center: Core Tactile Controls */}
        <div className="mx-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void toggleMic()}
            aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
            title="Mute / Unmute (M)"
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-colors",
              micOn
                ? "bg-[#232631] text-white hover:bg-[#2E3240]"
                : "bg-red-500 text-white hover:bg-red-400"
            )}
          >
            {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => void toggleCam()}
            aria-label={camOn ? "Turn camera off" : "Turn camera on"}
            title="Camera (V)"
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-colors",
              camOn
                ? "bg-[#232631] text-white hover:bg-[#2E3240]"
                : "bg-red-500 text-white hover:bg-red-400"
            )}
          >
            {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => void toggleScreenShare()}
            aria-label={screenOn ? "Stop presenting" : "Present screen"}
            title="Present screen"
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-colors",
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
            onClick={() => setCaptionsOn((v) => !v)}
            aria-label="Toggle live closed captions"
            title="Live captions (C)"
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full text-xs font-bold transition-colors",
              captionsOn
                ? "bg-[#E29763] text-[#1A120C]"
                : "bg-[#232631] text-white hover:bg-[#2E3240]"
            )}
          >
            CC
          </button>

          {/* Reactions */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setReactionMenuOpen((v) => !v)}
              aria-label="Send reaction"
              title="Reactions"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#232631] text-white hover:bg-[#2E3240]"
            >
              <Smile className="h-5 w-5" />
            </button>
            {reactionMenuOpen && (
              <div className="absolute bottom-14 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/[0.12] bg-[#181B24] px-2 py-1.5 shadow-2xl">
                {REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setReactionMenuOpen(false);
                      void postSignal({ action: "reaction", emoji });
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-lg hover:bg-white/[0.12]"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void toggleHand()}
            aria-label={handRaised ? "Lower hand" : "Raise hand"}
            title="Raise hand (H)"
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full transition-colors",
              handRaised
                ? "bg-amber-400 text-[#1A120C]"
                : "bg-[#232631] text-white hover:bg-[#2E3240]"
            )}
          >
            <Hand className="h-5 w-5" />
          </button>

          {isHost && (
            <>
              <button
                type="button"
                onClick={() => void toggleRecording()}
                title={
                  meeting.encryptionMode === "E2EE"
                    ? "Recording disabled in E2EE rooms"
                    : captureState.recordingActive
                    ? "Stop recording"
                    : "Start recording"
                }
                className={cn(
                  "hidden h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold sm:inline-flex",
                  captureState.recordingActive
                    ? "bg-red-600 text-white"
                    : "bg-[#232631] text-white hover:bg-[#2E3240]"
                )}
              >
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    captureState.recordingActive
                      ? "animate-pulse bg-white"
                      : "bg-red-500"
                  )}
                />
                {captureState.recordingActive ? "Stop Rec" : "Rec"}
              </button>
              <button
                type="button"
                onClick={() => void toggleSavedTranscription()}
                title="Toggle saved transcript"
                className={cn(
                  "hidden h-11 items-center gap-1 rounded-full px-3 text-xs font-medium lg:inline-flex",
                  captureState.transcribingActive
                    ? "bg-amber-500/25 text-amber-200"
                    : "bg-[#232631] text-[#D5DAE4] hover:bg-[#2E3240]"
                )}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Transcript
              </button>
            </>
          )}

          {/* Leave / End For All */}
          <div className="relative ml-1">
            {isHost ? (
              <>
                <button
                  type="button"
                  onClick={() => setEndMenuOpen((v) => !v)}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-red-600 px-5 text-xs font-semibold text-white hover:bg-red-500"
                >
                  <PhoneHangUp className="h-4 w-4" />
                  <span className="hidden sm:inline">Leave</span>
                </button>
                {endMenuOpen && (
                  <div className="absolute bottom-14 right-0 w-52 space-y-1 rounded-2xl border border-white/[0.12] bg-[#181B24] p-2 shadow-2xl">
                    <button
                      type="button"
                      onClick={() => void handleLeave(false)}
                      className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-white/[0.08]"
                    >
                      Just leave call
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLeave(true)}
                      className="w-full rounded-xl bg-red-600/20 px-3 py-2 text-left text-xs font-semibold text-red-300 hover:bg-red-600/35"
                    >
                      End meeting for everyone
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleLeave(false)}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-red-600 px-5 text-xs font-semibold text-white hover:bg-red-500"
              >
                <PhoneHangUp className="h-4 w-4" />
                <span className="hidden sm:inline">Leave</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Side Panel Toggles */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSideTab((t) => (t === "people" ? null : "people"))}
            aria-label="People"
            title="People & Waiting room"
            className={cn(
              "relative flex h-10 w-10 items-center justify-center rounded-full transition-colors",
              sideTab === "people"
                ? "bg-[#E29763]/20 text-[#E29763]"
                : "text-[#D5DAE4] hover:bg-white/[0.08]"
            )}
          >
            <Users className="h-4 w-4" />
            <span className="absolute -right-0.5 -top-0.5 rounded-full bg-white/[0.14] px-1.5 text-[10px] font-semibold">
              {admittedCount}
            </span>
            {isHost && waitingCount > 0 && (
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 animate-pulse rounded-full bg-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSideTab((t) => (t === "chat" ? null : "chat"))}
            aria-label="Chat"
            title="In-call chat"
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-full transition-colors",
              sideTab === "chat"
                ? "bg-[#E29763]/20 text-[#E29763]"
                : "text-[#D5DAE4] hover:bg-white/[0.08]"
            )}
          >
            <MessageSquare className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setSideTab((t) => (t === "activities" ? null : "activities"))
            }
            aria-label="Activities: Polls, Q&A, Breakout rooms"
            title="Polls, Q&A & Breakout rooms"
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-full transition-colors",
              sideTab === "activities"
                ? "bg-[#E29763]/20 text-[#E29763]"
                : "text-[#D5DAE4] hover:bg-white/[0.08]"
            )}
          >
            <Eye className="h-4 w-4" />
          </button>

          {isHost && (
            <button
              type="button"
              onClick={() => setSideTab((t) => (t === "host" ? null : "host"))}
              aria-label="Host controls"
              title="Host controls & Integrations"
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-full transition-colors",
                sideTab === "host"
                  ? "bg-[#E29763]/20 text-[#E29763]"
                  : "text-[#D5DAE4] hover:bg-white/[0.08]"
              )}
            >
              <ShieldCheck className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShortcutsOpen((v) => !v)}
            aria-label="Keyboard shortcuts"
            title="Shortcuts (Shift+?)"
            className="hidden h-10 w-10 items-center justify-center rounded-full text-[#9CA3B2] hover:bg-white/[0.08] hover:text-white lg:flex"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
