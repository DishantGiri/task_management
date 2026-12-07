import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/permissions";
import { getEmployeeLeaderboard } from "@/lib/queries/leaderboard";
import { LeaderboardClient } from "@/components/dashboard/leaderboard-client";

export default async function LeaderboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?reauth=1");

  const dataset = await getEmployeeLeaderboard();

  return <LeaderboardClient dataset={dataset} currentUserId={user.id} />;
}
