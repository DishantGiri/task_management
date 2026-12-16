import type { MeetingEncryptionMode } from "@prisma/client";
import type { MeetingCapabilities } from "@/lib/meetings/types";

export function getMeetingCapabilities(): MeetingCapabilities {
  const livekitUrl = (
    process.env.LIVEKIT_URL ||
    process.env.NEXT_PUBLIC_LIVEKIT_URL ||
    ""
  ).trim();
  const livekitKey = (process.env.LIVEKIT_API_KEY || "").trim();
  const livekitSecret = (process.env.LIVEKIT_API_SECRET || "").trim();
  const livekitConfigured = Boolean(livekitUrl && livekitKey && livekitSecret);

  const turnConfigured = Boolean(
    (process.env.TURN_URL || process.env.NEXT_PUBLIC_TURN_URL || "").trim()
  );

  const egressFlag = (process.env.LIVEKIT_EGRESS_ENABLED || "").trim().toLowerCase();
  const cloudRecordingConfigured =
    livekitConfigured && (egressFlag === "true" || egressFlag === "1");

  const sipDialInConfigured =
    livekitConfigured &&
    Boolean((process.env.LIVEKIT_SIP_TRUNK_ID || "").trim());

  const rtmpBroadcastConfigured = cloudRecordingConfigured;

  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();
  const aiProvider: MeetingCapabilities["aiProvider"] = groqKey
    ? "groq"
    : geminiKey
    ? "gemini"
    : openaiKey
    ? "openai"
    : "extractive-local";

  const googleCalendarConfigured = Boolean(
    (process.env.GOOGLE_CALENDAR_CLIENT_ID || "").trim() &&
      (process.env.GOOGLE_CALENDAR_CLIENT_SECRET || "").trim()
  );
  const outlookCalendarConfigured = Boolean(
    (process.env.MICROSOFT_CLIENT_ID || "").trim() &&
      (process.env.MICROSOFT_CLIENT_SECRET || "").trim()
  );

  const speechTranslationConfigured = Boolean(
    (process.env.SPEECH_TRANSLATION_API_KEY || "").trim() ||
      groqKey ||
      geminiKey ||
      openaiKey
  );

  const studioAudioEnhancementsConfigured = Boolean(
    (process.env.MEETING_STUDIO_AUDIO_PROVIDER || "").trim()
  );

  return {
    mediaTransport: livekitConfigured ? "livekit" : "webrtc-mesh",
    livekitConfigured,
    turnConfigured,
    cloudRecordingConfigured,
    localRecordingSupported: true,
    sipDialInConfigured,
    rtmpBroadcastConfigured,
    aiProvider,
    aiCloudConfigured: Boolean(groqKey || geminiKey || openaiKey),
    googleCalendarConfigured,
    outlookCalendarConfigured,
    e2eeSupported: livekitConfigured,
    speechTranslationConfigured,
    studioAudioEnhancementsConfigured,
  };
}

/**
 * Enforces hard cryptographic compatibility rules when a room uses E2EE.
 * Server-side recording, server-side transcription, AI processing, SIP/PSTN
 * phone bridging, and RTMP public streaming require server media decryption
 * and MUST be blocked in E2EE rooms on both backend and UI.
 */
export function getE2eeRestrictions(encryptionMode: MeetingEncryptionMode) {
  const isE2ee = encryptionMode === "E2EE";
  return {
    isE2ee,
    canServerRecord: !isE2ee,
    canServerTranscribe: !isE2ee,
    canUseAiNotes: !isE2ee,
    canUseSipPhone: !isE2ee,
    canUseRtmpBroadcast: !isE2ee,
    reason: isE2ee
      ? "Disabled in End-to-End Encrypted (E2EE) rooms because the server cannot decrypt media."
      : null,
  };
}
