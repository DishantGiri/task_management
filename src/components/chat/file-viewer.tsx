"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  ExternalLink,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/shared/theme-provider";
import { formatBytes } from "@/components/chat/chat-utils";
import { FileKindIcon, getFileKind, type FileKind } from "@/components/chat/file-kind";
import type { ChatAttachmentDTO } from "@/lib/chat/types";

const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 500;
const MAX_COLS = 50;

/* ------------------------------- loaders --------------------------------- */

type Loaded =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "text"; text: string; truncated: boolean }
  | { state: "table"; sheets: { name: string; rows: string[][] }[] }
  | { state: "html"; html: string };

function parseDelimited(text: string, delimiter: string): string[][] {
  // Small RFC-4180-ish parser: quotes, escaped quotes, newlines in quotes.
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      if (rows.length >= MAX_ROWS) break;
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toLocaleString();
  return String(v);
}

async function loadPreview(file: ChatAttachmentDTO, kind: FileKind): Promise<Loaded> {
  const res = await fetch(file.url, { cache: "force-cache" });
  if (!res.ok) return { state: "error", message: "Couldn't load this file." };

  switch (kind.preview) {
    case "text":
    case "csv": {
      const blob = await res.blob();
      const truncated = blob.size > MAX_TEXT_BYTES;
      const text = await blob.slice(0, MAX_TEXT_BYTES).text();
      if (kind.preview === "csv") {
        const delimiter = file.fileName.toLowerCase().endsWith(".tsv") ? "\t" : ",";
        return { state: "table", sheets: [{ name: "Sheet", rows: parseDelimited(text, delimiter) }] };
      }
      return { state: "text", text, truncated };
    }
    case "docx": {
      const mammoth = await import("mammoth");
      const arrayBuffer = await res.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer });
      return { state: "html", html: result.value || "<p><em>This document is empty.</em></p>" };
    }
    case "xlsx": {
      const { default: readXlsxFile } = await import("read-excel-file/browser");
      const blob = await res.blob();
      const sheets = (await readXlsxFile(blob)) as Array<{
        sheet: string;
        data: unknown[][];
      }>;
      return {
        state: "table",
        sheets: sheets.map((s) => ({
          name: s.sheet,
          rows: s.data
            .slice(0, MAX_ROWS)
            .map((r: unknown[]) => r.slice(0, MAX_COLS).map(cellText)),
        })),
      };
    }
    default:
      return { state: "error", message: "No preview for this file." };
  }
}

/* ------------------------------- renderers -------------------------------- */

function TablePreview({ sheets }: { sheets: { name: string; rows: string[][] }[] }) {
  const [active, setActive] = useState(0);
  const sheet = sheets[active] ?? sheets[0];
  const rows = sheet?.rows ?? [];
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);

  return (
    <div className="flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white text-[#20232B] shadow-2xl dark:bg-[#15171C] dark:text-[#E6E8EE]">
      {sheets.length > 1 && (
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#EAECF0] p-1.5 dark:border-white/[0.08]">
          {sheets.map((s, i) => (
            <button
              key={`${s.name}-${i}`}
              type="button"
              onClick={() => setActive(i)}
              className={cn(
                "shrink-0 rounded-lg px-3 py-1 text-[12px] font-medium",
                i === active
                  ? "bg-[#F0FDF4] text-[#15803D] dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]"
                  : "text-[#6B7280] hover:bg-[#F3F4F6] dark:hover:bg-white/[0.05]"
              )}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        {rows.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-[#8B919E]">This sheet is empty.</p>
        ) : (
          <table className="border-collapse text-[12.5px]">
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className={ri === 0 ? "sticky top-0 z-10 bg-[#F7F8FA] font-semibold dark:bg-[#1C1F26]" : ""}>
                  <td className="sticky left-0 border border-[#EAECF0] bg-[#F7F8FA] px-2 py-1 text-right text-[11px] text-[#9CA3AF] dark:border-white/[0.07] dark:bg-[#1C1F26]">
                    {ri + 1}
                  </td>
                  {Array.from({ length: width }).map((_, ci) => (
                    <td
                      key={ci}
                      className="max-w-[320px] truncate border border-[#EAECF0] px-2.5 py-1 dark:border-white/[0.07]"
                      title={r[ci] ?? ""}
                    >
                      {r[ci] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {rows.length >= MAX_ROWS && (
        <p className="shrink-0 border-t border-[#EAECF0] px-3 py-1.5 text-[11.5px] text-[#8B919E] dark:border-white/[0.08]">
          Showing the first {MAX_ROWS} rows. Download the file to see everything.
        </p>
      )}
    </div>
  );
}

function DocPreview({ html }: { html: string }) {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  // Rendered in a sandboxed frame without scripts, so document links/markup can't run code.
  const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:40px 48px;font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;
      color:${dark ? "#E6E8EE" : "#20232B"};background:${dark ? "#15171C" : "#fff"};}
    h1,h2,h3{line-height:1.25} img{max-width:100%;height:auto}
    table{border-collapse:collapse;margin:12px 0} td,th{border:1px solid ${dark ? "#333" : "#ddd"};padding:4px 8px}
    a{color:${dark ? "#E8A677" : "#B55E27"}}
  </style></head><body>${html}</body></html>`;
  return (
    <iframe
      title="Document preview"
      sandbox=""
      srcDoc={srcDoc}
      className="h-full w-full max-w-4xl rounded-xl bg-white shadow-2xl dark:bg-[#15171C]"
    />
  );
}

function Unsupported({ file, kind }: { file: ChatAttachmentDTO; kind: FileKind }) {
  return (
    <div className="flex max-w-sm flex-col items-center rounded-2xl bg-white/5 p-8 text-center text-white">
      <FileKindIcon kind={kind} size="lg" />
      <p className="mt-4 text-[15px] font-semibold">{file.fileName}</p>
      <p className="mt-1 text-[12.5px] text-white/60">
        {kind.label}
        {file.fileSize > 0 ? ` · ${formatBytes(file.fileSize)}` : ""}
      </p>
      <p className="mt-3 text-[13px] text-white/70">
        This file type can&apos;t be previewed here yet. Download it to open on your device.
      </p>
      <a
        href={`${file.url}?download=1`}
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#E29763] px-4 py-2 text-[13px] font-semibold text-[#1A120C] hover:bg-[#EBA77A]"
      >
        <Download className="h-4 w-4" />
        Download
      </a>
    </div>
  );
}

/* --------------------------------- viewer --------------------------------- */

export function FileViewer({
  files,
  index,
  onIndex,
  onClose,
}: {
  files: ChatAttachmentDTO[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const file = files[index];
  const kind = useMemo(
    () => (file ? getFileKind(file.fileName, file.mimeType) : null),
    [file]
  );
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [zoom, setZoom] = useState(1);

  const needsLoad =
    kind?.preview === "text" ||
    kind?.preview === "csv" ||
    kind?.preview === "docx" ||
    kind?.preview === "xlsx";

  useEffect(() => {
    setZoom(1);
    if (!file || !kind || !needsLoad) return;
    let alive = true;
    setLoaded({ state: "loading" });
    loadPreview(file, kind)
      .then((r) => alive && setLoaded(r))
      .catch(() => alive && setLoaded({ state: "error", message: "This file couldn't be opened for preview." }));
    return () => {
      alive = false;
    };
  }, [file, kind, needsLoad]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowRight" && index < files.length - 1) onIndex(index + 1);
      else if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [files.length, index, onClose, onIndex]);

  if (!file || !kind) return null;
  const canOpenTab = ["image", "pdf", "video", "audio", "text"].includes(kind.preview ?? "");

  let body: React.ReactNode;
  switch (kind.preview) {
    case "image": {
      const isSvg =
        file.mimeType.toLowerCase().includes("svg") ||
        file.fileName.toLowerCase().endsWith(".svg");
      body = (
        <img
          src={file.url}
          alt={file.fileName}
          className={cn(
            "max-h-full max-w-full rounded-lg object-contain shadow-2xl transition-transform",
            isSvg && "h-[60vh] w-[60vw] min-h-[280px] min-w-[280px] p-4"
          )}
          style={{ transform: `scale(${zoom})` }}
        />
      );
      break;
    }
    case "pdf":
      body = (
        <iframe
          title={file.fileName}
          src={`${file.url}#view=FitH`}
          className="h-full w-full max-w-5xl rounded-xl bg-white shadow-2xl"
        />
      );
      break;
    case "video":
      body = (
        <video src={file.url} controls autoPlay className="max-h-full max-w-full rounded-xl bg-black shadow-2xl" />
      );
      break;
    case "audio":
      body = (
        <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-2xl bg-white/5 p-8">
          <FileKindIcon kind={kind} size="lg" />
          <p className="text-center text-[14px] font-medium text-white">{file.fileName}</p>
          <audio src={file.url} controls autoPlay className="w-full" />
        </div>
      );
      break;
    case "text":
    case "csv":
    case "docx":
    case "xlsx":
      body =
        loaded.state === "loading" ? (
          <Loader2 className="h-6 w-6 animate-spin text-white/70" />
        ) : loaded.state === "error" ? (
          <Unsupported file={file} kind={{ ...kind, preview: null }} />
        ) : loaded.state === "text" ? (
          <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-[#15171C]">
            <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-5 font-mono text-[12.5px] leading-relaxed text-[#20232B] dark:text-[#E6E8EE]">
              {loaded.text}
            </pre>
            {loaded.truncated && (
              <p className="border-t border-[#EAECF0] px-3 py-1.5 text-[11.5px] text-[#8B919E] dark:border-white/[0.08]">
                Showing the first 2 MB. Download the file to see everything.
              </p>
            )}
          </div>
        ) : loaded.state === "table" ? (
          <TablePreview sheets={loaded.sheets} />
        ) : (
          <DocPreview html={loaded.html} />
        );
      break;
    default:
      body = <Unsupported file={file} kind={kind} />;
  }

  const btn =
    "rounded-full p-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview: ${file.fileName}`}
      className="fixed inset-0 z-[70] flex flex-col bg-black/90 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="flex items-center gap-3 px-4 py-3 text-white" onClick={(e) => e.stopPropagation()}>
        <FileKindIcon kind={kind} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-medium">{file.fileName}</p>
          <p className="text-[11.5px] text-white/55">
            {kind.label}
            {file.fileSize > 0 ? ` · ${formatBytes(file.fileSize)}` : ""}
            {files.length > 1 ? ` · ${index + 1} of ${files.length}` : ""}
          </p>
        </div>
        {kind.preview === "image" && (
          <>
            <button type="button" aria-label="Zoom out" className={btn} disabled={zoom <= 0.5} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
              <ZoomOut className="h-4 w-4" />
            </button>
            <button type="button" aria-label="Zoom in" className={btn} disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
              <ZoomIn className="h-4 w-4" />
            </button>
          </>
        )}
        {canOpenTab && (
          <a href={file.url} target="_blank" rel="noopener noreferrer" aria-label="Open in new tab" title="Open in new tab" className={btn}>
            <ExternalLink className="h-4 w-4" />
          </a>
        )}
        <a href={`${file.url}?download=1`} aria-label="Download" title="Download" className={btn}>
          <Download className="h-4 w-4" />
        </a>
        <button type="button" aria-label="Close preview" onClick={onClose} className={btn}>
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto px-4 pb-6 sm:px-16"
        onClick={(e) => {
          // Only clicks on the dark backdrop close the viewer.
          if (e.target === e.currentTarget) onClose();
          else e.stopPropagation();
        }}
      >
        {index > 0 && (
          <button
            type="button"
            aria-label="Previous file"
            onClick={(e) => {
              e.stopPropagation();
              onIndex(index - 1);
            }}
            className="absolute left-3 z-10 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        {body}
        {index < files.length - 1 && (
          <button
            type="button"
            aria-label="Next file"
            onClick={(e) => {
              e.stopPropagation();
              onIndex(index + 1);
            }}
            className="absolute right-3 z-10 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
