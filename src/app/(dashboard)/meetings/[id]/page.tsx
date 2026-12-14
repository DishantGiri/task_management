import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import {
  canActorAccessArtifacts,
  isMeetingHostOrCoHost,
  resolveMeetingActor,
} from "@/lib/meetings/security";
import {
  MEETING_PARTICIPANT_INCLUDE,
  MEETING_SUMMARY_INCLUDE,
  serializeAiNote,
  serializeMeetingParticipant,
  serializeMeetingPoll,
  serializeMeetingQaItem,
  serializeMeetingRecording,
  serializeMeetingSummary,
  serializeTranscriptSegment,
} from "@/lib/meetings/serializers";
import { getLiveMeetingPeers } from "@/lib/meetings/realtime";
import { MeetingSummaryClient } from "@/components/meetings/meeting-summary-client";

export const dynamic = "force-dynamic";

export default async function MeetingSummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const meeting = await prisma.meeting.findFirst({
    where: { OR: [{ id }, { code: id.toLowerCase() }] },
    include: MEETING_SUMMARY_INCLUDE,
  });
  if (!meeting) notFound();

  const actor = await resolveMeetingActor(meeting.id);
  const canRead = await canActorAccessArtifacts(meeting, actor);
  if (!canRead) redirect("/meetings");

  const isHost = isMeetingHostOrCoHost(meeting, actor);

  const [
    recordings,
    transcript,
    aiNotes,
    participants,
    polls,
    qaItems,
    projects,
    users,
  ] = await Promise.all([
    prisma.meetingRecording.findMany({
      where: { meetingId: meeting.id },
      orderBy: { startedAt: "desc" },
    }),
    prisma.meetingTranscriptSegment.findMany({
      where: { meetingId: meeting.id },
      orderBy: [{ offsetSec: "asc" }, { createdAt: "asc" }],
      take: 1000,
    }),
    prisma.meetingAiNote.findMany({
      where: { meetingId: meeting.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.meetingParticipant.findMany({
      where: { meetingId: meeting.id },
      include: MEETING_PARTICIPANT_INCLUDE,
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    }),
    prisma.meetingPoll.findMany({
      where: { meetingId: meeting.id },
      include: { votes: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.meetingQaItem.findMany({
      where: { meetingId: meeting.id, ...(isHost ? {} : { isHidden: false }) },
      include: { upvotes: true },
      orderBy: [{ upvoteCount: "desc" }, { createdAt: "desc" }],
    }),
    prisma.project.findMany({
      where:
        user.role === "ADMIN"
          ? { status: { not: "ARCHIVED" } }
          : {
              status: { not: "ARCHIVED" },
              OR: [
                { managerId: user.id },
                { members: { some: { userId: user.id } } },
              ],
            },
      select: { id: true, code: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const voterKey = actor.participant?.id ?? actor.actorKey;

  return (
    <MeetingSummaryClient
      meeting={serializeMeetingSummary(
        meeting,
        getLiveMeetingPeers(meeting.id).length
      )}
      isHost={isHost}
      initialRecordings={recordings.map((r) =>
        serializeMeetingRecording(r, actor.actorKey)
      )}
      initialTranscript={transcript.map(serializeTranscriptSegment)}
      initialAiNotes={aiNotes.map(serializeAiNote)}
      participants={participants.map(serializeMeetingParticipant)}
      polls={polls.map((p) => serializeMeetingPoll(p, voterKey, isHost))}
      qaItems={qaItems.map((q) => serializeMeetingQaItem(q, voterKey))}
      projects={projects}
      users={users}
    />
  );
}
