import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { optimizeUploadedImage } from "@/lib/images/optimize";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (Number(request.headers.get("content-length")) > 11 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Photos must be under 10 MB." },
      { status: 413 },
    );
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size || file.size > 10 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Choose a photo or GIF under 10 MB." },
      { status: 400 },
    );
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  let mimeType = "";
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255])))
    mimeType = "image/jpeg";
  if (
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    mimeType = "image/png";
  if (["GIF87a", "GIF89a"].includes(buffer.subarray(0, 6).toString()))
    mimeType = "image/gif";
  if (
    buffer.subarray(0, 4).toString() === "RIFF" &&
    buffer.subarray(8, 12).toString() === "WEBP"
  )
    mimeType = "image/webp";
  if (!mimeType)
    return NextResponse.json(
      { error: "Use a JPG, PNG, WebP, or GIF." },
      { status: 400 },
    );
  const optimized = await optimizeUploadedImage({
    buffer,
    mimeType,
    fileName: file.name.slice(0, 255),
  });
  const storageName = randomUUID();
  const directory = path.join(process.cwd(), "uploads", "social");
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, storageName), optimized.buffer);
  try {
    const upload = await prisma.socialUpload.create({
      data: {
        uploaderId: user.id,
        fileName: optimized.fileName.slice(0, 255),
        mimeType: optimized.mimeType,
        storageName,
      },
    });
    return NextResponse.json({
      id: upload.id,
      fileName: upload.fileName,
      mimeType: optimized.mimeType,
    });
  } catch {
    await unlink(path.join(directory, storageName)).catch(() => {});
    return NextResponse.json(
      { error: "Upload failed. Please try again." },
      { status: 500 },
    );
  }
}
