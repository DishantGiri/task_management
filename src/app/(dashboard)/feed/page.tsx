import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getSocialPosts } from "@/actions/social";
import { SocialFeed } from "@/components/social/social-feed";

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { post } = await searchParams;
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const [initial, users, meetings, posterCounts] = await Promise.all([
    getSocialPosts({ postId: post }),
    prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true, avatarUrl: true },
      orderBy: { name: "asc" },
    }),
    // Sidebar: your next meetings (in chats you're in), over the coming week.
    prisma.chatMeeting.findMany({
      where: {
        cancelledAt: null,
        startsAt: { gte: new Date(now.getTime() - 60 * 60 * 1000), lte: weekAhead },
        conversation: { members: { some: { userId: user.id } } },
      },
      select: {
        id: true,
        title: true,
        startsAt: true,
        durationMin: true,
        conversationId: true,
        conversation: { select: { type: true, name: true } },
      },
      orderBy: { startsAt: "asc" },
      take: 6,
    }),
    // Sidebar: who posted most in the last 7 days.
    prisma.socialPost.groupBy({
      by: ["authorId"],
      where: { createdAt: { gte: weekAgo } },
      _count: { _all: true },
      orderBy: { _count: { authorId: "desc" } },
      take: 5,
    }),
  ]);
  const upcomingMeetings = meetings
    .filter((m) => m.startsAt.getTime() + m.durationMin * 60_000 > now.getTime())
    .slice(0, 3)
    .map((m) => ({
      id: m.id,
      title: m.title,
      startsAt: m.startsAt.toISOString(),
      durationMin: m.durationMin,
      conversationId: m.conversationId,
      where: m.conversation.type === "GROUP" ? m.conversation.name : null,
    }));
  const topPosters = posterCounts.flatMap((row) => {
    const person = users.find((u) => u.id === row.authorId);
    return person ? [{ ...person, posts: row._count._all }] : [];
  });
  return (
    <SocialFeed
      key={post ?? "feed"}
      initial={initial}
      users={users}
      me={{
        id: user.id,
        name: user.name,
        avatarUrl: user.avatarUrl,
        role: user.role,
      }}
      postId={post}
      sidebar={{ upcomingMeetings, topPosters }}
    />
  );
}
