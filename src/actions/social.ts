"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAuth, createNotification } from "@/lib/permissions";

const author = {
  id: true,
  name: true,
  avatarUrl: true,
  designation: true,
} as const;
const postInclude = {
  author: { select: author },
  uploads: { select: { id: true, fileName: true, mimeType: true } },
  reactions: {
    select: {
      userId: true,
      emoji: true,
      user: { select: { name: true, avatarUrl: true } },
    },
  },
  _count: { select: { comments: true } },
} as const;

export async function getSocialPosts(
  input: { cursor?: string; category?: string; postId?: string } = {},
) {
  await requireAuth();
  const rows = await prisma.socialPost.findMany({
    where: {
      ...(input.postId ? { id: input.postId } : {}),
      ...(input.category && input.category !== "ALL"
        ? { category: input.category }
        : {}),
    },
    include: postInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    take: 21,
  });
  return {
    posts: rows.slice(0, 20).map((post) => ({
      ...post,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
    })),
    hasMore: rows.length > 20,
  };
}

const contentSchema = z.string().trim().max(5000);
const postSchema = z
  .object({
    content: contentSchema,
    category: z.enum(["UPDATE", "MEME", "MOMENT"]),
    uploadIds: z.array(z.string().min(1)).max(4).default([]),
  })
  .refine(
    (value) => value.content.length > 0 || value.uploadIds.length > 0,
    "Write something or add a photo.",
  );

async function notifyMentions(
  content: string,
  postId: string,
  actorId: string,
  actorName: string,
  previousContent = "",
) {
  const previousIds = new Set(
    [...previousContent.matchAll(/@\[[^\]]+\]\(([^)]+)\)/g)].map(
      (match) => match[1],
    ),
  );
  const ids = [...content.matchAll(/@\[[^\]]+\]\(([^)]+)\)/g)]
    .map((match) => match[1])
    .filter((id) => !previousIds.has(id));
  if (!ids.length) return;
  const users = await prisma.user.findMany({
    where: {
      id: { in: [...new Set(ids)].slice(0, 50), not: actorId },
      status: "ACTIVE",
    },
    select: { id: true },
  });
  await Promise.allSettled(
    users.map((user) =>
      createNotification({
        userId: user.id,
        actorId,
        type: "MENTION",
        title: "Mentioned in the social feed",
        message: `${actorName} mentioned you in a post or comment.`,
        link: `/feed?post=${postId}`,
      }),
    ),
  );
}

export async function publishSocialPost(input: unknown) {
  const user = await requireAuth();
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { content, category, uploadIds } = parsed.data;
  const ids = [...new Set(uploadIds)];
  try {
    const post = await prisma.$transaction(async (tx) => {
      const created = await tx.socialPost.create({
        data: { authorId: user.id, content, category },
      });
      const claimed = await tx.socialUpload.updateMany({
        where: { id: { in: ids }, uploaderId: user.id, postId: null },
        data: { postId: created.id },
      });
      if (claimed.count !== ids.length)
        throw new Error(
          "Some photos are unavailable. Remove them and upload again.",
        );
      return created;
    });
    await notifyMentions(content, post.id, user.id, user.name).catch(
      console.error,
    );
    revalidatePath("/feed");
    return { success: true };
  } catch {
    return { error: "Could not publish. Check your photos and try again." };
  }
}

export async function editSocialPost(id: string, content: string) {
  const user = await requireAuth();
  const parsed = contentSchema.safeParse(content);
  if (!parsed.success)
    return { error: "Posts can contain up to 5,000 characters." };
  const post = await prisma.socialPost.findFirst({
    where: { id, authorId: user.id },
    include: { _count: { select: { uploads: true } } },
  });
  if (!post) return { error: "Post unavailable." };
  if (!parsed.data && !post._count.uploads)
    return { error: "Write something before saving." };
  await prisma.socialPost.update({
    where: { id },
    data: { content: parsed.data },
  });
  await notifyMentions(parsed.data, id, user.id, user.name, post.content).catch(
    console.error,
  );
  revalidatePath("/feed");
  return { success: true };
}

export async function deleteSocialPost(id: string) {
  const user = await requireAuth();
  await prisma.socialPost.deleteMany({
    where: { id, ...(user.role === "ADMIN" ? {} : { authorId: user.id }) },
  });
  revalidatePath("/feed");
  return { success: true };
}

export async function reactToSocialPost(postId: string, emoji: string | null) {
  const user = await requireAuth();
  if (emoji !== null && !["👍", "❤️", "😂", "🎉", "🔥", "👏"].includes(emoji))
    return { error: "Choose a reaction." };
  if (
    !(await prisma.socialPost.findUnique({
      where: { id: postId },
      select: { id: true },
    }))
  )
    return { error: "Post unavailable." };
  if (emoji === null) {
    await prisma.socialReaction.deleteMany({
      where: { postId, userId: user.id },
    });
  } else {
    await prisma.socialReaction.upsert({
      where: { postId_userId: { postId, userId: user.id } },
      create: { postId, userId: user.id, emoji },
      update: { emoji },
    });
  }
  revalidatePath("/feed");
  return { success: true };
}

const ALLOWED_REACTIONS = ["👍", "❤️", "😂", "🎉", "🔥", "👏"];

const commentSelectInclude = {
  author: { select: author },
  reactions: {
    select: {
      userId: true,
      emoji: true,
      user: { select: { name: true, avatarUrl: true } },
    },
    orderBy: { createdAt: "asc" as const },
  },
} as const;

export async function getSocialComments(postId: string, cursor?: string) {
  await requireAuth();
  const rows = await prisma.socialComment.findMany({
    where: { postId, parentId: null },
    include: {
      ...commentSelectInclude,
      replies: {
        include: commentSelectInclude,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    take: 31,
  });
  return {
    comments: rows.slice(0, 30).map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      replies: row.replies.map((reply) => ({
        ...reply,
        createdAt: reply.createdAt.toISOString(),
      })),
    })),
    hasMore: rows.length > 30,
  };
}

export async function commentOnSocialPost(
  postId: string,
  content: string,
  parentId?: string | null,
) {
  const user = await requireAuth();
  const parsed = z.string().trim().min(1).max(3000).safeParse(content);
  if (!parsed.success)
    return { error: "Write a comment or attach a GIF before posting." };
  const post = await prisma.socialPost.findUnique({
    where: { id: postId },
    select: { authorId: true },
  });
  if (!post) return { error: "Post unavailable." };

  let resolvedParentId: string | null = null;
  let replyAuthorId: string | null = null;
  if (parentId) {
    const parent = await prisma.socialComment.findFirst({
      where: { id: parentId, postId },
      select: { id: true, parentId: true, authorId: true },
    });
    if (!parent) return { error: "Comment unavailable." };
    // Keep threads 2 levels deep so replies never indent off-screen
    resolvedParentId = parent.parentId ?? parent.id;
    replyAuthorId = parent.authorId;
  }

  await prisma.socialComment.create({
    data: {
      postId,
      authorId: user.id,
      parentId: resolvedParentId,
      content: parsed.data,
    },
  });

  const notifications: Promise<unknown>[] = [
    notifyMentions(parsed.data, postId, user.id, user.name),
  ];

  if (replyAuthorId && replyAuthorId !== user.id) {
    notifications.push(
      createNotification({
        userId: replyAuthorId,
        actorId: user.id,
        type: "COMMENT_ADDED",
        title: "New reply to your comment",
        message: `${user.name} replied to your comment.`,
        link: `/feed?post=${postId}`,
      }),
    );
  }

  if (post.authorId !== user.id && post.authorId !== replyAuthorId) {
    notifications.push(
      createNotification({
        userId: post.authorId,
        actorId: user.id,
        type: "COMMENT_ADDED",
        title: resolvedParentId
          ? "New reply on your post"
          : "New comment on your post",
        message: resolvedParentId
          ? `${user.name} replied to a comment on your post.`
          : `${user.name} commented on your post.`,
        link: `/feed?post=${postId}`,
      }),
    );
  }

  await Promise.allSettled(notifications);
  revalidatePath("/feed");
  return { success: true };
}

export async function reactToSocialComment(commentId: string, emoji: string) {
  const user = await requireAuth();
  if (!ALLOWED_REACTIONS.includes(emoji)) {
    return { error: "Choose a valid reaction." };
  }
  const comment = await prisma.socialComment.findUnique({
    where: { id: commentId },
    select: { id: true, authorId: true, postId: true },
  });
  if (!comment) return { error: "Comment unavailable." };

  const existing = await prisma.socialCommentReaction.findUnique({
    where: {
      commentId_userId: {
        commentId,
        userId: user.id,
      },
    },
  });

  if (existing && existing.emoji === emoji) {
    await prisma.socialCommentReaction.delete({ where: { id: existing.id } });
    revalidatePath("/feed");
    return { success: true, active: false, emoji: null };
  }

  await prisma.socialCommentReaction.upsert({
    where: {
      commentId_userId: {
        commentId,
        userId: user.id,
      },
    },
    create: {
      commentId,
      userId: user.id,
      emoji,
    },
    update: {
      emoji,
    },
  });

  revalidatePath("/feed");
  return { success: true, active: true, emoji };
}

export async function deleteSocialComment(id: string) {
  const user = await requireAuth();
  await prisma.socialComment.deleteMany({
    where: { id, ...(user.role === "ADMIN" ? {} : { authorId: user.id }) },
  });
  revalidatePath("/feed");
  return { success: true };
}
