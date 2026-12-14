import { MeetingRoomExperience } from "@/components/meetings/meeting-room-experience";

export const dynamic = "force-dynamic";

export default async function MeetRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ invite?: string }>;
}) {
  const { code } = await params;
  const { invite } = await searchParams;
  return <MeetingRoomExperience code={code} inviteToken={invite} />;
}
