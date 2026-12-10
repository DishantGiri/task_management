import { PrismaClient } from "@prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

function createAdapter() {
  const rawUrl =
    process.env.DATABASE_URL ||
    "mysql://root:vanxunipaxi@127.0.0.1:3306/meridian_work";
  const parsed = new URL(rawUrl);

  return new PrismaMariaDb({
    host: parsed.hostname || "127.0.0.1",
    port: parsed.port ? parseInt(parsed.port, 10) : 3306,
    user: decodeURIComponent(parsed.username || "root"),
    password: decodeURIComponent(parsed.password || ""),
    database: parsed.pathname.replace(/^\//, "") || "meridian_work",
    connectionLimit: 10,
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const cachedPrisma =
  globalForPrisma.prisma &&
  "milestone" in globalForPrisma.prisma &&
  "projectPost" in globalForPrisma.prisma &&
  "personalNote" in globalForPrisma.prisma &&
  "personalNoteShare" in globalForPrisma.prisma &&
  "stickyNote" in globalForPrisma.prisma &&
  "projectCustomField" in globalForPrisma.prisma &&
  "pushSubscription" in globalForPrisma.prisma &&
  "chatConversation" in globalForPrisma.prisma &&
  "chatAttachment" in globalForPrisma.prisma &&
  "chatMeeting" in globalForPrisma.prisma &&
  "socialPost" in globalForPrisma.prisma &&
  "socialCommentReaction" in globalForPrisma.prisma
    ? globalForPrisma.prisma
    : undefined;

// A cached client generated before a schema change lacks the new models.
// Close it instead of leaking its connection pool on every hot reload.
if (globalForPrisma.prisma && !cachedPrisma) {
  void globalForPrisma.prisma.$disconnect().catch(() => {});
  globalForPrisma.prisma = undefined;
}

export const prisma =
  cachedPrisma ??
  new PrismaClient({
    adapter: createAdapter(),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
