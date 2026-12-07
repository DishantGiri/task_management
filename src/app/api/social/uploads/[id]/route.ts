import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const { id } = await params;
  const upload = await prisma.socialUpload.findUnique({ where: { id } });
  if (!upload || (!upload.postId && upload.uploaderId !== user.id))
    return new NextResponse(null, { status: 404 });
  try {
    const bytes = await readFile(
      path.join(process.cwd(), "uploads", "social", upload.storageName),
    );
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": upload.mimeType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
