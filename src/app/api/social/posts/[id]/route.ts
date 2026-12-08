import { NextResponse } from "next/server";
import { stat } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/permissions";

export const dynamic = "force-dynamic";

/** One feed post, shaped for the post card shown when a post is shared in chat. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const post = await prisma.socialPost.findUnique({
    where: { id },
    select: {
      id: true,
      content: true,
      createdAt: true,
      updatedAt: true,
      author: { select: { id: true, name: true, avatarUrl: true, designation: true } },
      uploads: {
        select: { id: true, fileName: true, mimeType: true, storageName: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!post) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const uploads = await Promise.all(
    post.uploads.map(async (upload) => {
      const fileSize = await stat(
        path.join(process.cwd(), "uploads", "social", upload.storageName),
      )
        .then((s) => s.size)
        .catch(() => 0);
      return {
        id: upload.id,
        fileName: upload.fileName,
        mimeType: upload.mimeType,
        fileSize,
        url: `/api/social/uploads/${upload.id}`,
      };
    }),
  );

  return NextResponse.json({
    data: {
      id: post.id,
      content: post.content,
      createdAt: post.createdAt.toISOString(),
      edited: post.updatedAt.getTime() - post.createdAt.getTime() > 1000,
      author: post.author,
      uploads,
    },
  });
}
