"use client";

import {
  LayeredFile,
  LayeredFileArchive,
  LayeredFileAudio,
  LayeredFileCode,
  LayeredFileImage,
  LayeredFileSpreadsheet,
  LayeredFileText,
  LayeredFileVideo,
  LayeredPresentation,
} from "@/components/icons";
import { cn } from "@/lib/utils";

/** How a file can be shown inside the app without downloading it. */
export type PreviewMode =
  | "image"
  | "pdf"
  | "video"
  | "audio"
  | "text"
  | "csv"
  | "docx"
  | "xlsx"
  | null;

export interface FileKind {
  key:
    | "pdf"
    | "word"
    | "sheet"
    | "slides"
    | "image"
    | "video"
    | "audio"
    | "archive"
    | "code"
    | "text"
    | "other";
  label: string;
  Icon: typeof LayeredFile;
  /** Icon colour + soft background */
  tone: string;
  preview: PreviewMode;
}

const CODE_EXT = new Set([
  "js", "jsx", "ts", "tsx", "py", "java", "rb", "go", "rs", "php", "c", "h",
  "cpp", "cs", "swift", "kt", "sql", "sh", "yml", "yaml", "toml", "xml",
  "html", "css", "scss", "json", "prisma", "env", "ini", "conf",
]);
const TEXT_EXT = new Set(["txt", "md", "markdown", "log", "rtf"]);
const ARCHIVE_EXT = new Set(["zip", "rar", "7z", "tar", "gz", "tgz", "bz2"]);

export function fileExtension(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export function getFileKind(fileName: string, mimeType: string): FileKind {
  const ext = fileExtension(fileName);
  const mime = (mimeType || "").toLowerCase();

  if (mime === "application/pdf" || ext === "pdf") {
    return {
      key: "pdf",
      label: "PDF",
      Icon: LayeredFileText,
      tone: "text-[#DC2626] bg-[#FEF2F2] dark:text-[#F87171] dark:bg-[#F87171]/10",
      preview: "pdf",
    };
  }
  if (["doc", "docx", "odt"].includes(ext) || mime.includes("wordprocessingml") || mime === "application/msword") {
    return {
      key: "word",
      label: ext === "doc" ? "Word (.doc)" : "Word",
      Icon: LayeredFileText,
      tone: "text-[#2563EB] bg-[#EFF6FF] dark:text-[#60A5FA] dark:bg-[#60A5FA]/10",
      preview: ext === "docx" ? "docx" : null,
    };
  }
  if (["xls", "xlsx", "ods", "csv", "tsv"].includes(ext) || mime.includes("spreadsheetml") || mime === "text/csv") {
    return {
      key: "sheet",
      label: ext === "csv" || ext === "tsv" ? ext.toUpperCase() : "Excel",
      Icon: LayeredFileSpreadsheet,
      tone: "text-[#16A34A] bg-[#F0FDF4] dark:text-[#4ADE80] dark:bg-[#4ADE80]/10",
      preview: ext === "xlsx" ? "xlsx" : ext === "csv" || ext === "tsv" ? "csv" : null,
    };
  }
  if (["ppt", "pptx", "odp", "key"].includes(ext) || mime.includes("presentationml")) {
    return {
      key: "slides",
      label: "PowerPoint",
      Icon: LayeredPresentation,
      tone: "text-[#EA580C] bg-[#FFF7ED] dark:text-[#FB923C] dark:bg-[#FB923C]/10",
      preview: null,
    };
  }
  // Before media types: browsers often label .ts files as video/mp2t.
  if (CODE_EXT.has(ext)) {
    return {
      key: "code",
      label: ext.toUpperCase(),
      Icon: LayeredFileCode,
      tone: "text-[#475569] bg-[#F1F5F9] dark:text-[#94A3B8] dark:bg-[#94A3B8]/10",
      preview: "text",
    };
  }
  if (mime.startsWith("image/")) {
    return {
      key: "image",
      label: "Image",
      Icon: LayeredFileImage,
      tone: "text-[#9333EA] bg-[#FAF5FF] dark:text-[#C084FC] dark:bg-[#C084FC]/10",
      preview: mime.includes("svg") ? null : "image",
    };
  }
  if (mime.startsWith("video/")) {
    return {
      key: "video",
      label: "Video",
      Icon: LayeredFileVideo,
      tone: "text-[#DB2777] bg-[#FDF2F8] dark:text-[#F472B6] dark:bg-[#F472B6]/10",
      preview: "video",
    };
  }
  if (mime.startsWith("audio/")) {
    return {
      key: "audio",
      label: "Audio",
      Icon: LayeredFileAudio,
      tone: "text-[#0D9488] bg-[#F0FDFA] dark:text-[#2DD4BF] dark:bg-[#2DD4BF]/10",
      preview: "audio",
    };
  }
  if (ARCHIVE_EXT.has(ext) || mime.includes("zip") || mime.includes("compressed")) {
    return {
      key: "archive",
      label: ext ? ext.toUpperCase() : "Archive",
      Icon: LayeredFileArchive,
      tone: "text-[#CA8A04] bg-[#FEFCE8] dark:text-[#FACC15] dark:bg-[#FACC15]/10",
      preview: null,
    };
  }
  if (TEXT_EXT.has(ext) || mime.startsWith("text/")) {
    return {
      key: "text",
      label: ext ? ext.toUpperCase() : "Text",
      Icon: LayeredFileText,
      tone: "text-[#525866] bg-[#F3F4F6] dark:text-[#AEB4C0] dark:bg-white/[0.06]",
      preview: ext === "rtf" ? null : "text",
    };
  }
  return {
    key: "other",
    label: ext ? ext.toUpperCase() : "File",
    Icon: LayeredFile,
    tone: "text-[#6B7280] bg-[#F3F4F6] dark:text-[#9CA3AF] dark:bg-white/[0.06]",
    preview: null,
  };
}

export function FileKindIcon({
  kind,
  size = "md",
  className,
}: {
  kind: FileKind;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const box = { sm: "h-8 w-8 rounded-lg", md: "h-10 w-10 rounded-xl", lg: "h-14 w-14 rounded-2xl" }[size];
  const icon = { sm: 16, md: 20, lg: 28 }[size];
  const Icon = kind.Icon;
  return (
    <span
      className={cn("flex shrink-0 items-center justify-center", box, kind.tone, className)}
      aria-hidden
    >
      <Icon size={icon} style={{ width: icon, height: icon }} />
    </span>
  );
}
