import { execFile } from "child_process";
import { mkdir, readdir, stat, unlink, writeFile } from "fs/promises";
import path from "path";
import zlib from "zlib";
import { promisify } from "util";
import mysql from "mysql2/promise";

const execFileAsync = promisify(execFile);
const gzipAsync = promisify(zlib.gzip);

export const BACKUPS_DIR = path.join(process.cwd(), "backups");
// 0 = keep all daily auto-backups indefinitely (no automatic pruning)
export const AUTO_BACKUP_RETENTION_COUNT = 0;
export const BACKUP_FILENAME_REGEX =
  /^backup-(manual|auto)-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.sql\.gz$/;

export interface BackupFileInfo {
  fileName: string;
  type: "auto" | "manual";
  sizeBytes: number;
  createdAt: string;
}

const globalForBackup = globalThis as unknown as {
  __lakshyaBackupInFlight?: Promise<BackupFileInfo> | null;
  __lakshyaLastAutoCheckDate?: string;
};

interface ParsedDbUrl {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

function parseDatabaseUrl(): ParsedDbUrl {
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    throw new Error("DATABASE_URL is not configured.");
  }
  const u = new URL(raw);
  return {
    host: u.hostname || "127.0.0.1",
    port: u.port ? Number(u.port) : 3306,
    user: decodeURIComponent(u.username || "root"),
    password: decodeURIComponent(u.password || ""),
    database: u.pathname.replace(/^\//, ""),
  };
}

function getTodayDateStamp(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildBackupFilename(type: "auto" | "manual", now = new Date()): string {
  const date = getTodayDateStamp(now);
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return `backup-${type}-${date}_${hh}-${mm}-${ss}.sql.gz`;
}

async function dumpViaMysqldump(cfg: ParsedDbUrl): Promise<string> {
  const args = [
    `-h${cfg.host}`,
    `-P${cfg.port}`,
    `-u${cfg.user}`,
    "--single-transaction",
    "--routines",
    "--triggers",
    "--quick",
    cfg.database,
  ];
  const { stdout } = await execFileAsync("mysqldump", args, {
    env: { ...process.env, MYSQL_PWD: cfg.password },
    maxBuffer: 128 * 1024 * 1024, // 128 MB
    timeout: 120_000,
  });
  return stdout;
}

function escapeSqlValue(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "boolean") return val ? "1" : "0";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (val instanceof Date) {
    const iso = val.toISOString().slice(0, 19).replace("T", " ");
    return `'${iso}'`;
  }
  if (Buffer.isBuffer(val)) {
    return `X'${val.toString("hex")}'`;
  }
  const str =
    typeof val === "object" ? JSON.stringify(val) : String(val);
  return (
    "'" +
    str
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'")
      .replace(/\n/g, "\\n")
      .replace(/\r/g, "\\r")
      .replace(/\0/g, "\\0") +
    "'"
  );
}

async function dumpViaMysql2(cfg: ParsedDbUrl): Promise<string> {
  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
  });

  try {
    const lines: string[] = [
      `-- Lakshya MySQL Backup`,
      `-- Database: ${cfg.database}`,
      `-- Generated: ${new Date().toISOString()}`,
      `SET FOREIGN_KEY_CHECKS=0;`,
      `SET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';`,
      ``,
    ];

    const [tableRows] = await conn.query<mysql.RowDataPacket[]>(
      "SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'"
    );
    const tableNames = tableRows
      .map((r) => String(Object.values(r)[0] || ""))
      .filter(Boolean);

    for (const table of tableNames) {
      const [createRows] = await conn.query<mysql.RowDataPacket[]>(
        `SHOW CREATE TABLE \`${table}\``
      );
      const createSql = String(createRows[0]?.["Create Table"] || "");
      lines.push(`-- Table: \`${table}\``);
      lines.push(`DROP TABLE IF EXISTS \`${table}\`;`);
      lines.push(`${createSql};`);
      lines.push(``);

      const [dataRows] = await conn.query<mysql.RowDataPacket[]>(
        `SELECT * FROM \`${table}\``
      );
      if (dataRows.length > 0) {
        const cols = Object.keys(dataRows[0]);
        const colList = cols.map((c) => `\`${c}\``).join(", ");
        // Batch inserts in chunks of 100 rows
        for (let i = 0; i < dataRows.length; i += 100) {
          const chunk = dataRows.slice(i, i + 100);
          const valuesSql = chunk
            .map(
              (row) =>
                `(${cols.map((c) => escapeSqlValue(row[c])).join(", ")})`
            )
            .join(",\n");
          lines.push(`INSERT INTO \`${table}\` (${colList}) VALUES\n${valuesSql};`);
        }
        lines.push(``);
      }
    }

    lines.push(`SET FOREIGN_KEY_CHECKS=1;`);
    return lines.join("\n");
  } finally {
    await conn.end();
  }
}

export async function listBackups(): Promise<BackupFileInfo[]> {
  await mkdir(BACKUPS_DIR, { recursive: true });
  const entries = await readdir(BACKUPS_DIR);
  const valid = entries.filter((name) => BACKUP_FILENAME_REGEX.test(name));

  const infos = await Promise.all(
    valid.map(async (fileName) => {
      const fullPath = path.join(BACKUPS_DIR, fileName);
      const st = await stat(fullPath);
      const type: "auto" | "manual" = fileName.startsWith("backup-auto-")
        ? "auto"
        : "manual";
      return {
        fileName,
        type,
        sizeBytes: st.size,
        createdAt: st.mtime.toISOString(),
      };
    })
  );

  infos.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return infos;
}

async function pruneOldAutoBackups(): Promise<void> {
  if (AUTO_BACKUP_RETENTION_COUNT <= 0) return;
  const all = await listBackups();
  const autos = all.filter((b) => b.type === "auto");
  if (autos.length <= AUTO_BACKUP_RETENTION_COUNT) return;
  const toDelete = autos.slice(AUTO_BACKUP_RETENTION_COUNT);
  for (const b of toDelete) {
    try {
      await unlink(path.join(BACKUPS_DIR, b.fileName));
    } catch {
      // ignore if already removed
    }
  }
}

export async function createDatabaseBackup(
  type: "auto" | "manual"
): Promise<BackupFileInfo> {
  if (globalForBackup.__lakshyaBackupInFlight) {
    return globalForBackup.__lakshyaBackupInFlight;
  }

  const task = (async () => {
    await mkdir(BACKUPS_DIR, { recursive: true });
    const cfg = parseDatabaseUrl();

    let sql: string;
    try {
      sql = await dumpViaMysqldump(cfg);
    } catch {
      // Fallback to pure Node mysql2 dumper if mysqldump binary is unavailable
      sql = await dumpViaMysql2(cfg);
    }

    const compressed = await gzipAsync(Buffer.from(sql, "utf8"), { level: 6 });
    const now = new Date();
    const fileName = buildBackupFilename(type, now);
    const fullPath = path.join(BACKUPS_DIR, fileName);
    await writeFile(fullPath, compressed);

    if (type === "auto") {
      await pruneOldAutoBackups();
    }

    return {
      fileName,
      type,
      sizeBytes: compressed.byteLength,
      createdAt: now.toISOString(),
    };
  })();

  globalForBackup.__lakshyaBackupInFlight = task;
  try {
    return await task;
  } finally {
    globalForBackup.__lakshyaBackupInFlight = null;
  }
}

/**
 * Ensures at most 1 automatic backup is created per calendar day.
 * Safe to call from cron or opportunistically from Admin views.
 */
export async function runAutoDailyBackupIfDue(): Promise<{
  created: boolean;
  backup: BackupFileInfo | null;
}> {
  const todayStamp = getTodayDateStamp();
  const existing = await listBackups();
  const todayAuto = existing.find(
    (b) => b.type === "auto" && b.fileName.startsWith(`backup-auto-${todayStamp}`)
  );

  if (todayAuto) {
    globalForBackup.__lakshyaLastAutoCheckDate = todayStamp;
    return { created: false, backup: todayAuto };
  }

  const created = await createDatabaseBackup("auto");
  globalForBackup.__lakshyaLastAutoCheckDate = todayStamp;
  return { created: true, backup: created };
}

export function isValidBackupFilename(fileName: string): boolean {
  return BACKUP_FILENAME_REGEX.test(fileName);
}
