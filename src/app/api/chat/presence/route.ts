import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/permissions";
import { getChatOnlineUserIds } from "@/lib/notifications/emitter";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ data: getChatOnlineUserIds() });
}
