import { NextRequest, NextResponse } from "next/server";
import { readFile, unlink } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSafeInline(mime: string): boolean {
  const m = (mime || "").toLowerCase();
  // SVGs uploaded to chat are sanitized on upload and served with a strict sandbox CSP.
  if (m.startsWith("image/")) return true;
  if (m === "application/pdf") return true;
  if (m.startsWith("video/") || m.startsWith("audio/")) return true;
  return m === "text/plain" || m === "text/csv";
}

function resolveUpload(storagePath: string): string | null {
  const resolved = path.resolve(process.cwd(), storagePath);
  const root = path.resolve(process.cwd(), "uploads");
  return resolved.startsWith(root + path.sep) ? resolved : null;
}

/** Serve a chat file to members of its conversation. ?download=1 forces a download. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const att = await prisma.chatAttachment.findFirst({
    where: {
      id,
      conversation: { members: { some: { userId: user.id } } },
    },
    include: { message: { select: { deletedAt: true } } },
  });
  if (!att || att.message?.deletedAt) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  // Unsent uploads are visible only to the uploader.
  if (!att.messageId && att.uploaderId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const filePath = resolveUpload(att.storagePath);
  if (!filePath) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  try {
    const bytes = await readFile(filePath);
    const mime = att.mimeType || "application/octet-stream";
    const forceDownload = request.nextUrl.searchParams.get("download") === "1";
    const disposition = !forceDownload && isSafeInline(mime) ? "inline" : "attachment";
    const asciiName = att.fileName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "");
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(bytes.length),
        "Content-Disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(att.fileName)}`,
        "X-Content-Type-Options": "nosniff",
        // Chrome refuses to render PDFs under a CSP sandbox, so PDFs get a
        // plugin-friendly policy; everything else stays fully sandboxed.
        "Content-Security-Policy":
          mime === "application/pdf"
            ? "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; object-src 'self'"
            : "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}

/** Remove an upload that hasn't been sent yet (composer "x"). */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const att = await prisma.chatAttachment.findFirst({
    where: { id, uploaderId: user.id, messageId: null },
  });
  if (!att) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await prisma.chatAttachment.delete({ where: { id } });
  const filePath = resolveUpload(att.storagePath);
  if (filePath) await unlink(filePath).catch(() => {});
  return NextResponse.json({ ok: true });
}
