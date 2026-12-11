import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCurrentUser } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const SAFE_FILE_RE = /^[a-f0-9-]+\.(jpg|jpeg|png|webp|gif)$/i;

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ file: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { file } = await params;
  const match = file.match(SAFE_FILE_RE);
  if (!match) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = match[1]!.toLowerCase();
  const fullPath = path.join(process.cwd(), "uploads", "chat-avatars", file);
  try {
    const buffer = await readFile(fullPath);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": MIME_BY_EXT[ext] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
