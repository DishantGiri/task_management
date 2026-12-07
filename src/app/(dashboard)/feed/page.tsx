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
  const [initial, users] = await Promise.all([
    getSocialPosts({ postId: post }),
    prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true, avatarUrl: true },
      orderBy: { name: "asc" },
    }),
  ]);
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
    />
  );
}
