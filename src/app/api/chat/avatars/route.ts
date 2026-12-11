import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/permissions";
import { optimizeUploadedImage } from "@/lib/images/optimize";

export const dynamic = "force-dynamic";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function detectImageType(buffer: Buffer): { mimeType: string; ext: string } | null {
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }
  if (
    buffer
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return { mimeType: "image/png", ext: "png" };
  }
  if (["GIF87a", "GIF89a"].includes(buffer.subarray(0, 6).toString())) {
    return { mimeType: "image/gif", ext: "gif" };
  }
  if (
    buffer.subarray(0, 4).toString() === "RIFF" &&
    buffer.subarray(8, 12).toString() === "WEBP"
  ) {
    return { mimeType: "image/webp", ext: "webp" };
  }
  return null;
}

function extForMime(mimeType: string, fallback: string): string {
  switch (mimeType) {
    case "image/webp":
      return "webp";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/gif":
      return "gif";
    default:
      return fallback;
  }
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (Number(request.headers.get("content-length")) > MAX_AVATAR_BYTES + 256 * 1024) {
    return NextResponse.json(
      { error: "Image must be under 5 MB." },
      { status: 413 }
    );
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size || file.size > MAX_AVATAR_BYTES) {
    return NextResponse.json(
      { error: "Choose an image under 5 MB." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectImageType(buffer);
  if (!detected) {
    return NextResponse.json(
      { error: "Use a JPG, PNG, WebP, or GIF image." },
      { status: 400 }
    );
  }

  const optimized = await optimizeUploadedImage({
    buffer,
    mimeType: detected.mimeType,
    fileName: file.name.slice(0, 255),
  });

  const ext = extForMime(optimized.mimeType, detected.ext);
  const fileName = `${randomUUID()}.${ext}`;
  const directory = path.join(process.cwd(), "uploads", "chat-avatars");
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, fileName), optimized.buffer);

  return NextResponse.json({
    url: `/api/chat/avatars/${fileName}`,
  });
}
