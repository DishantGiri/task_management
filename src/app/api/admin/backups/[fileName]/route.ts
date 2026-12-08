import { NextRequest, NextResponse } from "next/server";
import { readFile, unlink } from "fs/promises";
import path from "path";
import { getCurrentUser } from "@/lib/permissions";
import { BACKUPS_DIR, isValidBackupFilename } from "@/lib/backup";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ fileName: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden — Admins only" }, { status: 403 });
  }

  const { fileName } = await params;
  if (!isValidBackupFilename(fileName)) {
    return NextResponse.json({ error: "Invalid backup filename" }, { status: 400 });
  }

  try {
    const fullPath = path.join(BACKUPS_DIR, fileName);
    const data = await readFile(fullPath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": String(data.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Backup file not found" }, { status: 404 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden — Admins only" }, { status: 403 });
  }

  const { fileName } = await params;
  if (!isValidBackupFilename(fileName)) {
    return NextResponse.json({ error: "Invalid backup filename" }, { status: 400 });
  }

  try {
    const fullPath = path.join(BACKUPS_DIR, fileName);
    await unlink(fullPath);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Backup file not found" }, { status: 404 });
  }
}
