export type TaskLinkKind = "spreadsheet" | "document" | "design" | "code" | "link";

export function normalizeTaskLinkUrl(
  raw: string
): { url: string; hostname: string } | { error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: "Please enter a valid URL." };
  }
  if (trimmed.length > 2048) {
    return { error: "URL is too long (maximum 2048 characters)." };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("file:")
  ) {
    return { error: "Only http and https links are allowed." };
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { error: "Only http and https links are allowed." };
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || (!hostname.includes(".") && hostname !== "localhost")) {
      return { error: "Please enter a valid web URL (e.g. https://docs.google.com/spreadsheets/...)." };
    }
    return {
      url: parsed.toString(),
      hostname: hostname.replace(/^www\./, ""),
    };
  } catch {
    return { error: "Please enter a valid web URL (e.g. https://docs.google.com/spreadsheets/...)." };
  }
}

export function getTaskLinkKind(url: string): TaskLinkKind {
  const lower = url.toLowerCase();

  if (
    lower.includes("docs.google.com/spreadsheets") ||
    lower.includes("sheets.google.com") ||
    lower.includes("excel.office.com") ||
    lower.includes("excel.cloud.microsoft") ||
    lower.includes(":x:/") ||
    /\.(xlsx|xls|csv|ods)(\?|#|$)/i.test(lower) ||
    lower.includes("airtable.com") ||
    lower.includes("smartsheet.com") ||
    lower.includes("coda.io")
  ) {
    return "spreadsheet";
  }

  if (
    lower.includes("docs.google.com/document") ||
    lower.includes("docs.google.com/presentation") ||
    lower.includes("notion.so") ||
    lower.includes("notion.site") ||
    lower.includes("confluence")
  ) {
    return "document";
  }

  if (
    lower.includes("figma.com") ||
    lower.includes("canva.com") ||
    lower.includes("miro.com")
  ) {
    return "design";
  }

  if (
    lower.includes("github.com") ||
    lower.includes("gitlab.com") ||
    lower.includes("bitbucket.org")
  ) {
    return "code";
  }

  return "link";
}

export function deriveDefaultLinkTitle(url: string): string {
  const lower = url.toLowerCase();

  if (lower.includes("docs.google.com/spreadsheets") || lower.includes("sheets.google.com")) {
    return "Google Sheet";
  }
  if (lower.includes("docs.google.com/document")) {
    return "Google Doc";
  }
  if (lower.includes("docs.google.com/presentation")) {
    return "Google Slides";
  }
  if (lower.includes("docs.google.com/forms")) {
    return "Google Form";
  }
  if (lower.includes("drive.google.com")) {
    return "Google Drive";
  }
  if (
    lower.includes("excel.office.com") ||
    lower.includes("excel.cloud.microsoft") ||
    lower.includes(":x:/") ||
    /\.(xlsx|xls|csv|ods)(\?|#|$)/i.test(lower)
  ) {
    return "Excel Spreadsheet";
  }
  if (lower.includes("airtable.com")) {
    return "Airtable Base";
  }
  if (lower.includes("figma.com")) {
    return "Figma File";
  }
  if (lower.includes("notion.so") || lower.includes("notion.site")) {
    return "Notion Page";
  }

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const segments = parsed.pathname.split("/").filter(Boolean);
    const lastSegment = segments[segments.length - 1];
    if (lastSegment && lastSegment.length <= 60) {
      const cleaned = decodeURIComponent(lastSegment).replace(/[-_]+/g, " ");
      const combined = `${host} · ${cleaned}`;
      return combined.slice(0, 120);
    }
    return host.slice(0, 120);
  } catch {
    return url.slice(0, 120);
  }
}
