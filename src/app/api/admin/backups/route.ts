import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/permissions";
import {
  AUTO_BACKUP_RETENTION_COUNT,
  createDatabaseBackup,
  listBackups,
  runAutoDailyBackupIfDue,
} from "@/lib/backup";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden — Admins only" }, { status: 403 });
  }

  try {
    // Ensure today's automatic daily backup exists (at most once per day)
    await runAutoDailyBackupIfDue().catch(() => {});
    const backups = await listBackups();
    const lastAutoBackup = backups.find((b) => b.type === "auto") ?? null;

    return NextResponse.json({
      backups,
      lastAutoBackup,
      retentionCount: AUTO_BACKUP_RETENTION_COUNT,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to list database backups",
      },
      { status: 500 }
    );
  }
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden — Admins only" }, { status: 403 });
  }

  try {
    const backup = await createDatabaseBackup("manual");
    const backups = await listBackups();
    return NextResponse.json({ backup, backups }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create database backup",
      },
      { status: 500 }
    );
  }
}
