"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Lock,
  Mic,
  MicOff,
  Monitor,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  VideoOff,
} from "@/components/icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  MeetingCapabilities,
  MeetingSummaryDTO,
} from "@/lib/meetings/types";

export type BackgroundEffect =
  | "none"
  | "blur-soft"
  | "blur-strong"
  | "studio-warm"
  | "studio-obsidian";

export interface PreJoinJoinOptions {
  displayName: string;
  micOn: boolean;
  camOn: boolean;
  audioDeviceId: string;
  videoDeviceId: string;
  outputDeviceId: string;
  background: BackgroundEffect;
  isCompanion: boolean;
  handoff: boolean;
  audioOnlyLowBandwidth: boolean;
  noiseSuppression: boolean;
  echoCancellation: boolean;
}

export function MeetingPreJoin({
  meeting,
  capabilities,
  initialDisplayName,
  isGuest,
  joining,
  onJoin,
}: {
  meeting: MeetingSummaryDTO;
  capabilities: MeetingCapabilities;
  initialDisplayName: string;
  isGuest: boolean;
  joining: boolean;
  onJoin: (opts: PreJoinJoinOptions) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [micOn, setMicOn] = useState(meeting.allowMic);
  const [camOn, setCamOn] = useState(meeting.allowCamera);
  const [audioOnly, setAudioOnly] = useState(false);
  const [background, setBackground] = useState<BackgroundEffect>("none");
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [echoCancellation, setEchoCancellation] = useState(true);
  const [isCompanion, setIsCompanion] = useState(false);
  const [handoff, setHandoff] = useState(false);

  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [audioDeviceId, setAudioDeviceId] = useState("");
  const [videoDeviceId, setVideoDeviceId] = useState("");
  const [outputDeviceId, setOutputDeviceId] = useState("");

  const [micLevel, setMicLevel] = useState(0);
  const [deviceWarning, setDeviceWarning] = useState<string | null>(null);
  const [sinkSupported, setSinkSupported] = useState(false);

  const stopPreview = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const refreshDevices = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter((d) => d.kind === "audioinput");
      const cams = devices.filter((d) => d.kind === "videoinput");
      const spks = devices.filter((d) => d.kind === "audiooutput");
      setAudioInputs(mics);
      setVideoInputs(cams);
      setAudioOutputs(spks);
      if (!audioDeviceId && mics[0]?.deviceId) setAudioDeviceId(mics[0].deviceId);
      if (!videoDeviceId && cams[0]?.deviceId) setVideoDeviceId(cams[0].deviceId);
      if (!outputDeviceId && spks[0]?.deviceId) setOutputDeviceId(spks[0].deviceId);
    } catch {
      // ignore
    }
  }, [audioDeviceId, outputDeviceId, videoDeviceId]);

  useEffect(() => {
    setSinkSupported(
      typeof HTMLMediaElement !== "undefined" &&
        "setSinkId" in HTMLMediaElement.prototype
    );
  }, []);

  // Acquire live camera & mic preview + WebAudio mic level meter
  useEffect(() => {
    let alive = true;
    let rafId = 0;
    let audioCtx: AudioContext | null = null;

    const startPreview = async () => {
      stopPreview();
      setDeviceWarning(null);
      if (isCompanion) {
        setMicLevel(0);
        return;
      }
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setDeviceWarning(
          "Camera and microphone require HTTPS or localhost. You can still join in listen-only or Companion mode."
        );
        return;
      }

      const wantAudio = micOn;
      const wantVideo = camOn && !audioOnly;
      if (!wantAudio && !wantVideo) {
        setMicLevel(0);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: wantAudio
            ? {
                ...(audioDeviceId ? { deviceId: { exact: audioDeviceId } } : {}),
                echoCancellation,
                noiseSuppression,
                autoGainControl: true,
              }
            : false,
          video: wantVideo
            ? {
                ...(videoDeviceId ? { deviceId: { exact: videoDeviceId } } : {}),
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }
            : false,
        });
        if (!alive) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        void refreshDevices();

        if (stream.getAudioTracks().length > 0 && typeof AudioContext !== "undefined") {
          try {
            audioCtx = new AudioContext();
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
              if (!alive) return;
              analyser.getByteFrequencyData(data);
              let sum = 0;
              for (let i = 0; i < data.length; i++) sum += data[i];
              const avg = sum / data.length;
              setMicLevel(Math.min(100, Math.round((avg / 90) * 100)));
              rafId = requestAnimationFrame(tick);
            };
            tick();
          } catch {
            // AudioContext blocked until gesture
          }
        }
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setDeviceWarning(
            "Browser denied camera or microphone access. Grant permission in your address bar, or join audio-only / listen-only."
          );
        } else if (name === "NotFoundError") {
          setDeviceWarning(
            "No camera or microphone detected on this device. You can still join to listen and view presentations."
          );
        } else {
          setDeviceWarning(
            "Could not open your selected media device. Try another device or join with camera off."
          );
        }
      }
    };

    void startPreview();

    const onDeviceChange = () => void refreshDevices();
    navigator.mediaDevices?.addEventListener?.("devicechange", onDeviceChange);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      audioCtx?.close().catch(() => {});
      navigator.mediaDevices?.removeEventListener?.(
        "devicechange",
        onDeviceChange
      );
      stopPreview();
    };
  }, [
    audioDeviceId,
    audioOnly,
    camOn,
    echoCancellation,
    isCompanion,
    micOn,
    noiseSuppression,
    refreshDevices,
    stopPreview,
    videoDeviceId,
  ]);

  const testSpeaker = async () => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
      toast.success("Played test chime on active speaker");
      setTimeout(() => ctx.close().catch(() => {}), 500);
    } catch {
      toast.error("Speaker test blocked by browser audio policy");
    }
  };

  const handleSubmit = (companionOverride?: boolean) => {
    const cleanName = displayName.trim();
    if (!cleanName) {
      toast.error("Please enter your display name");
      return;
    }
    stopPreview();
    const useCompanion = companionOverride ?? isCompanion;
    onJoin({
      displayName: cleanName,
      micOn: useCompanion ? false : micOn,
      camOn: useCompanion || audioOnly ? false : camOn,
      audioDeviceId,
      videoDeviceId,
      outputDeviceId,
      background,
      isCompanion: useCompanion,
      handoff,
      audioOnlyLowBandwidth: audioOnly,
      noiseSuppression,
      echoCancellation,
    });
  };

  const bgPreviewClass =
    background === "blur-soft"
      ? "backdrop-blur-sm"
      : background === "blur-strong"
      ? "backdrop-blur-md"
      : background === "studio-warm"
      ? "bg-gradient-to-br from-[#2B1D14] to-[#121013]"
      : background === "studio-obsidian"
      ? "bg-gradient-to-br from-[#141824] to-[#0B0C10]"
      : "";

  return (
    <div className="min-h-screen bg-[#F5F7FA] px-4 py-6 text-[#181B22] dark:bg-[#0B0C10] dark:text-[#F4F6FA] sm:px-6 lg:py-10">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/meetings"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E6EE] bg-white px-3.5 py-1.5 text-xs font-medium text-[#525866] hover:bg-[#F3F5F8] dark:border-white/[0.08] dark:bg-[#14161D] dark:text-[#A0A7B4] dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Taskquay Meetings
          </Link>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-[#E2E6EE] bg-white px-2.5 py-1 font-mono text-[11px] text-[#525866] dark:border-white/[0.08] dark:bg-[#14161D] dark:text-[#A0A7B4]">
              {meeting.code}
            </span>
            {meeting.encryptionMode === "E2EE" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#B55E27]/15 px-2.5 py-1 font-semibold text-[#B55E27] dark:bg-[#E29763]/20 dark:text-[#E29763]">
                <Lock className="h-3 w-3" />
                End-to-End Encrypted
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-300">
              <Users className="h-3 w-3" />
              {meeting.liveParticipantCount} in room
            </span>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Camera Preview & Device Controls */}
          <div className="space-y-4 lg:col-span-7">
            <div
              className={cn(
                "relative aspect-video w-full overflow-hidden rounded-[24px] border border-[#DCE1EA] bg-[#14161D] shadow-card dark:border-white/[0.10]",
                bgPreviewClass
              )}
            >
              {camOn && !audioOnly && !isCompanion ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={cn(
                    "h-full w-full -scale-x-100 object-cover transition-all",
                    background === "blur-soft" && "brightness-105 contrast-105",
                    background === "blur-strong" && "saturate-110"
                  )}
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-center text-white">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/[0.08] text-2xl font-semibold">
                    {(displayName.trim()[0] || "T").toUpperCase()}
                  </div>
                  <p className="text-sm font-medium text-white/90">
                    {isCompanion
                      ? "Companion Mode (Mic & Speaker Off)"
                      : audioOnly
                      ? "Audio-Only Low-Bandwidth Mode"
                      : "Camera is off"}
                  </p>
                </div>
              )}

              {/* Live Mic Level Meter */}
              <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-[11px] text-white backdrop-blur-md">
                {micOn && !isCompanion ? (
                  <Mic className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <MicOff className="h-3.5 w-3.5 text-red-400" />
                )}
                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all duration-75"
                    style={{ width: `${micOn && !isCompanion ? micLevel : 0}%` }}
                  />
                </div>
              </div>

              {/* Bottom Toggle Controls */}
              <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-white/[0.12] bg-black/65 px-3 py-2 backdrop-blur-md">
                <button
                  type="button"
                  disabled={isCompanion}
                  onClick={() => setMicOn((v) => !v)}
                  aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-full transition-colors disabled:opacity-40",
                    micOn && !isCompanion
                      ? "bg-white/[0.12] text-white hover:bg-white/[0.20]"
                      : "bg-red-500 text-white hover:bg-red-400"
                  )}
                >
                  {micOn && !isCompanion ? (
                    <Mic className="h-5 w-5" />
                  ) : (
                    <MicOff className="h-5 w-5" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={isCompanion || audioOnly}
                  onClick={() => setCamOn((v) => !v)}
                  aria-label={camOn ? "Turn camera off" : "Turn camera on"}
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-full transition-colors disabled:opacity-40",
                    camOn && !audioOnly && !isCompanion
                      ? "bg-white/[0.12] text-white hover:bg-white/[0.20]"
                      : "bg-red-500 text-white hover:bg-red-400"
                  )}
                >
                  {camOn && !audioOnly && !isCompanion ? (
                    <Video className="h-5 w-5" />
                  ) : (
                    <VideoOff className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {deviceWarning && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{deviceWarning}</span>
              </div>
            )}

            {/* Device & Background Pickers */}
            <div className="grid gap-3 rounded-[22px] border border-[#E4E8F0] bg-white p-4 dark:border-white/[0.08] dark:bg-[#13151C] sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#6B7280] dark:text-[#9AA1AD]">
                  Microphone
                </label>
                <select
                  value={audioDeviceId}
                  onChange={(e) => setAudioDeviceId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#DCE1EA] bg-white px-2 text-xs text-[#181B22] dark:border-white/[0.10] dark:bg-[#1B1E27] dark:text-white"
                >
                  {audioInputs.length === 0 && (
                    <option value="">Default microphone</option>
                  )}
                  {audioInputs.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Microphone ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#6B7280] dark:text-[#9AA1AD]">
                  Camera
                </label>
                <select
                  value={videoDeviceId}
                  onChange={(e) => setVideoDeviceId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#DCE1EA] bg-white px-2 text-xs text-[#181B22] dark:border-white/[0.10] dark:bg-[#1B1E27] dark:text-white"
                >
                  {videoInputs.length === 0 && (
                    <option value="">Default camera</option>
                  )}
                  {videoInputs.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-[#6B7280] dark:text-[#9AA1AD]">
                    Speaker
                  </label>
                  <button
                    type="button"
                    onClick={() => void testSpeaker()}
                    className="text-[11px] font-semibold text-[#B55E27] hover:underline dark:text-[#E29763]"
                  >
                    Test
                  </button>
                </div>
                {sinkSupported ? (
                  <select
                    value={outputDeviceId}
                    onChange={(e) => setOutputDeviceId(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#DCE1EA] bg-white px-2 text-xs text-[#181B22] dark:border-white/[0.10] dark:bg-[#1B1E27] dark:text-white"
                  >
                    {audioOutputs.length === 0 && (
                      <option value="">System default speaker</option>
                    )}
                    {audioOutputs.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Speaker ${i + 1}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="rounded-xl border border-[#E4E8F0] px-2.5 py-2 text-[11px] text-[#737987] dark:border-white/[0.08]">
                    System output (browser-managed)
                  </p>
                )}
              </div>

              {/* Background & Audio Enhancements */}
              <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F2F6] pt-3 dark:border-white/[0.06]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] dark:text-[#9AA1AD]">
                    <Sparkles className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
                    Background:
                  </span>
                  {(
                    [
                      ["none", "None"],
                      ["blur-soft", "Soft blur"],
                      ["blur-strong", "Strong blur"],
                      ["studio-warm", "Warm studio"],
                      ["studio-obsidian", "Obsidian"],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBackground(val)}
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                        background === val
                          ? "bg-[#B55E27] text-white dark:bg-[#E29763] dark:text-[#1A120C]"
                          : "bg-[#F3F4F6] text-[#525866] hover:bg-[#E5E7EB] dark:bg-white/[0.06] dark:text-[#A0A7B4]"
                      )}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#525866] dark:text-[#A0A7B4]">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={noiseSuppression}
                      onChange={(e) => setNoiseSuppression(e.target.checked)}
                    />
                    Noise suppression
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={echoCancellation}
                      onChange={(e) => setEchoCancellation(e.target.checked)}
                    />
                    Echo cancel
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Ready to Join Card */}
          <div className="flex flex-col justify-between rounded-[24px] border border-[#E4E8F0] bg-white p-6 shadow-subtle dark:border-white/[0.08] dark:bg-[#13151C] lg:col-span-5">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#B55E27] dark:text-[#E29763]">
                  Ready to join?
                </p>
                <h1 className="mt-1 text-xl font-semibold text-[#181B22] dark:text-[#F4F6FA]">
                  {meeting.title}
                </h1>
                {meeting.description && (
                  <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9AA1AD]">
                    {meeting.description}
                  </p>
                )}
              </div>

              <div className="space-y-2 rounded-2xl border border-[#EAECF0] bg-[#F8FAFC] p-3 text-xs dark:border-white/[0.07] dark:bg-white/[0.025]">
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280] dark:text-[#9AA1AD]">Host</span>
                  <span className="font-medium">{meeting.host.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280] dark:text-[#9AA1AD]">Policy</span>
                  <span className="inline-flex items-center gap-1 font-medium">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#B55E27] dark:text-[#E29763]" />
                    {meeting.accessPolicy.replace("_", " ")}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280] dark:text-[#9AA1AD]">Transport</span>
                  <span className="font-medium">
                    {capabilities.livekitConfigured
                      ? "LiveKit SFU"
                      : "Taskquay WebRTC"}
                  </span>
                </div>
                {meeting.waitingRoomEnabled && isGuest && (
                  <p className="rounded-xl bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                    Waiting room is active — the host will admit you shortly after you knock.
                  </p>
                )}
                {(meeting.autoRecord || meeting.autoTranscribe) &&
                  meeting.encryptionMode !== "E2EE" && (
                    <p className="rounded-xl bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                      Notice: Automatic{" "}
                      {[
                        meeting.autoRecord ? "recording" : "",
                        meeting.autoTranscribe ? "transcription" : "",
                      ]
                        .filter(Boolean)
                        .join(" & ")}{" "}
                      is enabled by workspace policy.
                    </p>
                  )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4B5563] dark:text-[#B4BAC6]">
                  {isGuest ? "Your display name (Guest)" : "Display name"}
                </label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter your name"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2 text-[#4B5563] dark:text-[#B4BAC6]">
                  <input
                    type="checkbox"
                    checked={audioOnly}
                    onChange={(e) => setAudioOnly(e.target.checked)}
                  />
                  Join audio-only (low-bandwidth mode)
                </label>
                <label className="flex items-center gap-2 text-[#4B5563] dark:text-[#B4BAC6]">
                  <input
                    type="checkbox"
                    checked={handoff}
                    onChange={(e) => setHandoff(e.target.checked)}
                  />
                  Switch here from another device (prevents duplicate audio)
                </label>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              <Button
                type="button"
                disabled={joining}
                onClick={() => handleSubmit(false)}
                className="h-11 w-full rounded-full bg-[#B55E27] text-sm font-semibold text-white hover:bg-[#9E4F1E] dark:bg-[#E29763] dark:text-[#1A120C] dark:hover:bg-[#EEAB7A]"
              >
                <Video className="mr-2 h-4 w-4" />
                {joining
                  ? "Connecting..."
                  : meeting.waitingRoomEnabled && isGuest
                  ? "Ask to join"
                  : "Join now"}
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={joining}
                onClick={() => {
                  setIsCompanion(true);
                  handleSubmit(true);
                }}
                className="h-10 w-full rounded-full text-xs font-semibold"
              >
                <Monitor className="mr-1.5 h-3.5 w-3.5" />
                Use Companion mode (no mic/speaker · present & chat)
              </Button>

              {meeting.project && (
                <p className="text-center text-[11px] text-[#737987]">
                  <Check className="mr-1 inline h-3 w-3 text-emerald-500" />
                  Linked to project <strong>{meeting.project.name}</strong>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
