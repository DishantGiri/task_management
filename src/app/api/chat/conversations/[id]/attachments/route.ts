import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";
import { optimizeUploadedImage } from "@/lib/images/optimize";
import { sanitizeSvgBuffer } from "@/lib/images/sanitize-svg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CHAT_MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB

const BLOCKED_EXTENSIONS = new Set([
  ".exe", ".sh", ".bat", ".cmd", ".msi", ".dll", ".js", ".mjs", ".cjs",
  ".php", ".html", ".htm", ".com", ".scr", ".ps1", ".vbs", ".jar",
]);

/** Upload one file into a conversation. It's linked to a message on send. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const member = await prisma.chatMember.findUnique({
    where: { conversationId_userId: { conversationId: id, userId: user.id } },
    select: { id: true },
  });
  if (!member) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > CHAT_MAX_FILE_SIZE + 512 * 1024) {
    return NextResponse.json(
      { error: "File is too large. The limit is 100 MB." },
      { status: 413 }
    );
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "No file received" }, { status: 400 });
    }
    if (file.size > CHAT_MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File is too large. The limit is 100 MB." },
        { status: 413 }
      );
    }

    const originalName = (file.name || "file").slice(0, 200);
    const ext = path.extname(originalName).toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: "This file type isn't allowed." },
        { status: 400 }
      );
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const isSvg =
      ext === ".svg" || (file.type || "").toLowerCase() === "image/svg+xml";

    let finalBuffer: Buffer;
    let finalMimeType: string;
    let finalFileName: string;
    let finalFileSize: number;

    if (isSvg) {
      const sanitized = sanitizeSvgBuffer(rawBuffer);
      if (!sanitized.ok) {
        return NextResponse.json({ error: sanitized.error }, { status: 400 });
      }
      finalBuffer = sanitized.buffer;
      finalMimeType = "image/svg+xml";
      finalFileName = originalName;
      finalFileSize = sanitized.buffer.byteLength;
    } else {
      const optimized = await optimizeUploadedImage({
        buffer: rawBuffer,
        mimeType: file.type || "application/octet-stream",
        fileName: originalName,
      });
      finalBuffer = optimized.buffer;
      finalMimeType = optimized.mimeType;
      finalFileName = optimized.fileName;
      finalFileSize = optimized.fileSize;
    }

    const safeName = finalFileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}-${safeName}`;
    const dir = path.join(process.cwd(), "uploads", "chat");
    await mkdir(dir, { recursive: true });
    const storagePath = path.join("uploads", "chat", unique);
    await writeFile(path.join(process.cwd(), storagePath), finalBuffer);

    const row = await prisma.chatAttachment.create({
      data: {
        conversationId: id,
        uploaderId: user.id,
        fileName: finalFileName,
        storagePath,
        mimeType: finalMimeType,
        fileSize: finalFileSize,
      },
      select: { id: true, fileName: true, mimeType: true, fileSize: true },
    });

    return NextResponse.json(
      { data: { ...row, url: `/api/chat/attachments/${row.id}` } },
      { status: 201 }
    );
  } catch (err) {
    console.error("Chat attachment upload error:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
