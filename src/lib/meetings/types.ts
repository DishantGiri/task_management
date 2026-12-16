import type {
  MeetingAccessPolicy,
  MeetingBroadcastStatus,
  MeetingEncryptionMode,
  MeetingParticipantRole,
  MeetingParticipantStatus,
  MeetingRecordingStatus,
  MeetingRecurrence,
  MeetingStatus,
} from "@prisma/client";

export interface MeetingCapabilities {
  mediaTransport: "livekit" | "webrtc-mesh";
  livekitConfigured: boolean;
  turnConfigured: boolean;
  cloudRecordingConfigured: boolean;
  localRecordingSupported: boolean;
  sipDialInConfigured: boolean;
  rtmpBroadcastConfigured: boolean;
  aiProvider: "groq" | "gemini" | "openai" | "extractive-local";
  aiCloudConfigured: boolean;
  googleCalendarConfigured: boolean;
  outlookCalendarConfigured: boolean;
  e2eeSupported: boolean;
  speechTranslationConfigured: boolean;
  studioAudioEnhancementsConfigured: boolean;
}

export interface MeetingSummaryDTO {
  id: string;
  code: string;
  title: string;
  description: string | null;
  hostId: string;
  host: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    designation: string | null;
  };
  project: { id: string; code: string; name: string; color: string } | null;
  task: { id: string; taskKey: string; title: string; projectId: string } | null;
  department: { id: string; name: string } | null;
  status: MeetingStatus;
  startsAt: string;
  endsAt: string | null;
  durationMin: number;
  timezone: string;
  recurrence: MeetingRecurrence;
  recurrenceEndAt: string | null;
  remindMinutes: number;
  startedAt: string | null;
  endedAt: string | null;
  cancelledAt: string | null;
  accessPolicy: MeetingAccessPolicy;
  waitingRoomEnabled: boolean;
  isLocked: boolean;
  encryptionMode: MeetingEncryptionMode;
  retentionDays: number;
  allowChat: boolean;
  allowScreenShare: boolean;
  allowReactions: boolean;
  allowPolls: boolean;
  allowQa: boolean;
  allowMic: boolean;
  allowCamera: boolean;
  allowGuestChat: boolean;
  allowGuestHistory: boolean;
  autoRecord: boolean;
  autoTranscribe: boolean;
  allowAiNotes: boolean;
  spotlightPeerId: string | null;
  broadcastStatus: MeetingBroadcastStatus;
  broadcastUrl: string | null;
  sipPin: string | null;
  liveParticipantCount: number;
  waitingCount: number;
  hasRecording: boolean;
  hasTranscript: boolean;
  hasAiNotes: boolean;
  createdAt: string;
}

export interface MeetingParticipantDTO {
  id: string;
  meetingId: string;
  userId: string | null;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  role: MeetingParticipantRole;
  status: MeetingParticipantStatus;
  isCompanion: boolean;
  isBlocked: boolean;
  canPublishAudio: boolean;
  canPublishVideo: boolean;
  canShareScreen: boolean;
  canChat: boolean;
  handRaisedAt: string | null;
  breakoutRoomId: string | null;
  joinedAt: string | null;
  leftAt: string | null;
  totalDurationSec: number;
}

export interface LivePeerDTO {
  peerId: string;
  participantId: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string | null;
  role: MeetingParticipantRole;
  isCompanion: boolean;
  breakoutRoomId: string | null;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  speaking: boolean;
  handRaisedAt: string | null;
  joinedAt: string;
}

export interface MeetingChatMessageDTO {
  id: string;
  meetingId: string;
  breakoutRoomId: string | null;
  participantId: string | null;
  senderUserId: string | null;
  senderName: string;
  isGuest: boolean;
  content: string;
  visibleToGuests: boolean;
  createdAt: string;
}

export interface MeetingPollDTO {
  id: string;
  meetingId: string;
  createdById: string;
  question: string;
  options: string[];
  isAnonymous: boolean;
  isClosed: boolean;
  showResults: boolean;
  createdAt: string;
  counts: number[];
  totalVotes: number;
  myVote: number | null;
  voters?: { optionIndex: number; voterName: string }[];
}

export interface MeetingQaItemDTO {
  id: string;
  meetingId: string;
  authorName: string;
  question: string;
  answer: string | null;
  isAnswered: boolean;
  isPinned: boolean;
  isHidden: boolean;
  upvoteCount: number;
  myUpvoted: boolean;
  createdAt: string;
}

export interface MeetingBreakoutRoomDTO {
  id: string;
  meetingId: string;
  name: string;
  isOpen: boolean;
  endsAt: string | null;
  helpRequestedAt: string | null;
  announcement: string | null;
  participantIds: string[];
}

export interface MeetingRecordingDTO {
  id: string;
  meetingId: string;
  provider: string;
  status: MeetingRecordingStatus;
  mimeType: string | null;
  fileSize: number | null;
  durationSec: number | null;
  startedAt: string;
  completedAt: string | null;
  expiresAt: string | null;
  deletedAt: string | null;
  errorMessage: string | null;
  playbackUrl: string | null;
  downloadUrl: string | null;
}

export interface MeetingTranscriptSegmentDTO {
  id: string;
  meetingId: string;
  speakerName: string;
  speakerUserId: string | null;
  language: string;
  text: string;
  translatedText: string | null;
  translatedLang: string | null;
  offsetSec: number;
  createdAt: string;
}

export interface MeetingAiDecision {
  text: string;
  timestampSec: number;
  speaker: string;
  sourceQuote: string;
}

export interface MeetingAiActionItem {
  id: string;
  title: string;
  suggestedAssigneeName: string | null;
  dueDateMentioned: string | null;
  timestampSec: number;
  sourceQuote: string;
  convertedTaskId: string | null;
}

export interface MeetingAiNoteDTO {
  id: string;
  meetingId: string;
  summary: string;
  decisions: MeetingAiDecision[];
  actionItems: MeetingAiActionItem[];
  provider: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingAnnotationStroke {
  id: string;
  authorName: string;
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

export type MeetingRealtimeEvent =
  | {
      kind: "meeting-updated";
      meetingId: string;
      patch: Partial<MeetingSummaryDTO>;
    }
  | {
      kind: "meeting-ended";
      meetingId: string;
      endedBy: string;
    }
  | {
      kind: "participant-waiting";
      meetingId: string;
      participant: MeetingParticipantDTO;
    }
  | {
      kind: "participant-updated";
      meetingId: string;
      participant: MeetingParticipantDTO;
    }
  | {
      kind: "participant-removed";
      meetingId: string;
      participantId: string;
      blocked: boolean;
    }
  | {
      kind: "peer-joined";
      meetingId: string;
      peer: LivePeerDTO;
    }
  | {
      kind: "peer-left";
      meetingId: string;
      peerId: string;
      participantId: string;
    }
  | {
      kind: "peer-updated";
      meetingId: string;
      peer: LivePeerDTO;
    }
  | {
      kind: "signal";
      meetingId: string;
      fromPeerId: string;
      toPeerId: string;
      signalType: "offer" | "answer" | "ice";
      payload: unknown;
    }
  | {
      kind: "force-mute";
      meetingId: string;
      targetParticipantId: string | "all";
      media: "audio" | "video" | "screen";
      byName: string;
    }
  | {
      kind: "chat-message";
      meetingId: string;
      message: MeetingChatMessageDTO;
    }
  | {
      kind: "reaction";
      meetingId: string;
      id: string;
      emoji: string;
      senderName: string;
      participantId: string;
    }
  | {
      kind: "poll-updated";
      meetingId: string;
      poll: MeetingPollDTO;
    }
  | {
      kind: "qa-updated";
      meetingId: string;
      item: MeetingQaItemDTO;
    }
  | {
      kind: "breakouts-updated";
      meetingId: string;
      rooms: MeetingBreakoutRoomDTO[];
      announcement?: string | null;
    }
  | {
      kind: "caption";
      meetingId: string;
      segment: MeetingTranscriptSegmentDTO;
      saved: boolean;
    }
  | {
      kind: "capture-status";
      meetingId: string;
      recordingActive: boolean;
      transcribingActive: boolean;
      recordingId?: string | null;
      broadcastStatus?: MeetingBroadcastStatus;
      actorName: string;
    }
  | {
      kind: "annotation";
      meetingId: string;
      action: "stroke" | "clear";
      stroke?: MeetingAnnotationStroke;
    }
  | {
      kind: "slide-sync";
      meetingId: string;
      slideIndex: number;
      presenterName: string;
    };
