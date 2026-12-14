import type { Prisma } from "@prisma/client";
import { signArtifactToken } from "@/lib/meetings/security";
import type {
  MeetingAiActionItem,
  MeetingAiDecision,
  MeetingAiNoteDTO,
  MeetingBreakoutRoomDTO,
  MeetingParticipantDTO,
  MeetingPollDTO,
  MeetingQaItemDTO,
  MeetingRecordingDTO,
  MeetingSummaryDTO,
  MeetingTranscriptSegmentDTO,
} from "@/lib/meetings/types";

export const MEETING_SUMMARY_INCLUDE = {
  host: {
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
      designation: true,
    },
  },
  project: {
    select: { id: true, code: true, name: true, color: true },
  },
  task: {
    select: { id: true, taskKey: true, title: true, projectId: true },
  },
  department: {
    select: { id: true, name: true },
  },
  _count: {
    select: {
      recordings: true,
      transcriptSegments: true,
      aiNotes: true,
    },
  },
  participants: {
    where: { status: "WAITING" },
    select: { id: true },
  },
} satisfies Prisma.MeetingInclude;

type MeetingSummaryRow = Prisma.MeetingGetPayload<{
  include: typeof MEETING_SUMMARY_INCLUDE;
}>;

export function serializeMeetingSummary(
  row: MeetingSummaryRow,
  liveParticipantCount = 0
): MeetingSummaryDTO {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description,
    hostId: row.hostId,
    host: row.host,
    project: row.project,
    task: row.task,
    department: row.department,
    status: row.status,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt?.toISOString() ?? null,
    durationMin: row.durationMin,
    timezone: row.timezone,
    recurrence: row.recurrence,
    recurrenceEndAt: row.recurrenceEndAt?.toISOString() ?? null,
    remindMinutes: row.remindMinutes,
    startedAt: row.startedAt?.toISOString() ?? null,
    endedAt: row.endedAt?.toISOString() ?? null,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    accessPolicy: row.accessPolicy,
    waitingRoomEnabled: row.waitingRoomEnabled,
    isLocked: row.isLocked,
    encryptionMode: row.encryptionMode,
    retentionDays: row.retentionDays,
    allowChat: row.allowChat,
    allowScreenShare: row.allowScreenShare,
    allowReactions: row.allowReactions,
    allowPolls: row.allowPolls,
    allowQa: row.allowQa,
    allowMic: row.allowMic,
    allowCamera: row.allowCamera,
    allowGuestChat: row.allowGuestChat,
    allowGuestHistory: row.allowGuestHistory,
    autoRecord: row.autoRecord,
    autoTranscribe: row.autoTranscribe,
    allowAiNotes: row.allowAiNotes,
    spotlightPeerId: row.spotlightPeerId,
    broadcastStatus: row.broadcastStatus,
    broadcastUrl: row.broadcastUrl,
    sipPin: row.sipPin,
    liveParticipantCount,
    waitingCount: row.participants.length,
    hasRecording: row._count.recordings > 0,
    hasTranscript: row._count.transcriptSegments > 0,
    hasAiNotes: row._count.aiNotes > 0,
    createdAt: row.createdAt.toISOString(),
  };
}

export const MEETING_PARTICIPANT_INCLUDE = {
  user: { select: { avatarUrl: true } },
} satisfies Prisma.MeetingParticipantInclude;

type ParticipantRow = Prisma.MeetingParticipantGetPayload<{
  include: typeof MEETING_PARTICIPANT_INCLUDE;
}>;

export function serializeMeetingParticipant(
  p: ParticipantRow
): MeetingParticipantDTO {
  return {
    id: p.id,
    meetingId: p.meetingId,
    userId: p.userId,
    displayName: p.displayName,
    email: p.email,
    avatarUrl: p.user?.avatarUrl ?? null,
    role: p.role,
    status: p.status,
    isCompanion: p.isCompanion,
    isBlocked: p.isBlocked,
    canPublishAudio: p.canPublishAudio,
    canPublishVideo: p.canPublishVideo,
    canShareScreen: p.canShareScreen,
    canChat: p.canChat,
    handRaisedAt: p.handRaisedAt?.toISOString() ?? null,
    breakoutRoomId: p.breakoutRoomId,
    joinedAt: p.joinedAt?.toISOString() ?? null,
    leftAt: p.leftAt?.toISOString() ?? null,
    totalDurationSec: p.totalDurationSec,
  };
}

export function serializeMeetingPoll(
  poll: Prisma.MeetingPollGetPayload<{ include: { votes: true } }>,
  voterKey: string,
  isHost: boolean
): MeetingPollDTO {
  const options = Array.isArray(poll.options)
    ? (poll.options as unknown[]).map((o) => String(o))
    : [];
  const counts = options.map(() => 0);
  let myVote: number | null = null;
  const voters: { optionIndex: number; voterName: string }[] = [];

  for (const v of poll.votes) {
    if (v.optionIndex >= 0 && v.optionIndex < counts.length) {
      counts[v.optionIndex] += 1;
    }
    if (v.voterKey === voterKey) {
      myVote = v.optionIndex;
    }
    if (!poll.isAnonymous) {
      voters.push({ optionIndex: v.optionIndex, voterName: v.voterName });
    }
  }

  const canSeeResults = poll.showResults || poll.isClosed || isHost;

  return {
    id: poll.id,
    meetingId: poll.meetingId,
    createdById: poll.createdById,
    question: poll.question,
    options,
    isAnonymous: poll.isAnonymous,
    isClosed: poll.isClosed,
    showResults: poll.showResults,
    createdAt: poll.createdAt.toISOString(),
    counts: canSeeResults ? counts : options.map(() => 0),
    totalVotes: poll.votes.length,
    myVote,
    voters: canSeeResults && !poll.isAnonymous ? voters : undefined,
  };
}

export function serializeMeetingQaItem(
  item: Prisma.MeetingQaItemGetPayload<{ include: { upvotes: true } }>,
  voterKey: string
): MeetingQaItemDTO {
  return {
    id: item.id,
    meetingId: item.meetingId,
    authorName: item.authorName,
    question: item.question,
    answer: item.answer,
    isAnswered: item.isAnswered,
    isPinned: item.isPinned,
    isHidden: item.isHidden,
    upvoteCount: item.upvoteCount,
    myUpvoted: item.upvotes.some((u) => u.voterKey === voterKey),
    createdAt: item.createdAt.toISOString(),
  };
}

export function serializeBreakoutRoom(
  room: Prisma.MeetingBreakoutRoomGetPayload<{
    include: { participants: { select: { id: true } } };
  }>
): MeetingBreakoutRoomDTO {
  return {
    id: room.id,
    meetingId: room.meetingId,
    name: room.name,
    isOpen: room.isOpen,
    endsAt: room.endsAt?.toISOString() ?? null,
    helpRequestedAt: room.helpRequestedAt?.toISOString() ?? null,
    announcement: room.announcement,
    participantIds: room.participants.map((p) => p.id),
  };
}

export function serializeMeetingRecording(
  rec: Prisma.MeetingRecordingGetPayload<Record<string, never>>,
  actorKey: string
): MeetingRecordingDTO {
  const usable =
    rec.status === "READY" &&
    !rec.deletedAt &&
    (!rec.expiresAt || rec.expiresAt.getTime() > Date.now());

  const playToken = usable
    ? signArtifactToken({ recordingId: rec.id, actorKey, mode: "play" })
    : null;
  const dlToken = usable
    ? signArtifactToken({ recordingId: rec.id, actorKey, mode: "download" })
    : null;

  return {
    id: rec.id,
    meetingId: rec.meetingId,
    provider: rec.provider,
    status: rec.deletedAt ? "DELETED" : rec.status,
    mimeType: rec.mimeType,
    fileSize: rec.fileSize,
    durationSec: rec.durationSec,
    startedAt: rec.startedAt.toISOString(),
    completedAt: rec.completedAt?.toISOString() ?? null,
    expiresAt: rec.expiresAt?.toISOString() ?? null,
    deletedAt: rec.deletedAt?.toISOString() ?? null,
    errorMessage: rec.errorMessage,
    playbackUrl: playToken
      ? `/api/meetings/${rec.meetingId}/recordings/${rec.id}?token=${encodeURIComponent(
          playToken
        )}`
      : null,
    downloadUrl: dlToken
      ? `/api/meetings/${rec.meetingId}/recordings/${rec.id}?token=${encodeURIComponent(
          dlToken
        )}&download=1`
      : null,
  };
}

export function serializeTranscriptSegment(
  seg: Prisma.MeetingTranscriptSegmentGetPayload<Record<string, never>>
): MeetingTranscriptSegmentDTO {
  return {
    id: seg.id,
    meetingId: seg.meetingId,
    speakerName: seg.speakerName,
    speakerUserId: seg.speakerUserId,
    language: seg.language,
    text: seg.text,
    translatedText: seg.translatedText,
    translatedLang: seg.translatedLang,
    offsetSec: seg.offsetSec,
    createdAt: seg.createdAt.toISOString(),
  };
}

export function serializeAiNote(
  note: Prisma.MeetingAiNoteGetPayload<Record<string, never>>
): MeetingAiNoteDTO {
  return {
    id: note.id,
    meetingId: note.meetingId,
    summary: note.summary,
    decisions: Array.isArray(note.decisions)
      ? (note.decisions as unknown as MeetingAiDecision[])
      : [],
    actionItems: Array.isArray(note.actionItems)
      ? (note.actionItems as unknown as MeetingAiActionItem[])
      : [],
    provider: note.provider,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  };
}
