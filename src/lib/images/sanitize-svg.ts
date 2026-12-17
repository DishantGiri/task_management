/**
 * Strict server-side SVG sanitizer for user-uploaded `.svg` files.
 * Strips scripts, event handlers, foreignObject/embedded HTML, XXE/ENTITY
 * declarations, external resource fetches, and javascript:/vbscript: URIs
 * while preserving safe vector graphics, gradients, filters, and internal `#id` refs.
 */

const MAX_SVG_BYTES = 5 * 1024 * 1024; // 5 MB

const DANGEROUS_PAIRED_TAGS = [
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "applet",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "audio",
  "video",
  "base",
  "meta",
  "link",
  "handler",
  "listener",
];

function sanitizeCssText(css: string): string {
  return css
    // Remove @import rules (can load external stylesheets)
    .replace(/@import\b[^;]*;?/gi, "")
    // Remove IE expression() and behavior:
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/behavior\s*:[^;"]*;?/gi, "")
    // Remove javascript:/vbscript: inside CSS
    .replace(/javascript\s*:/gi, "")
    .replace(/vbscript\s*:/gi, "")
    // Allow only internal fragment url(#id); strip external/data URLs in CSS
    .replace(/url\(\s*(['"]?)(?!#)[^)]*\1\s*\)/gi, "none");
}

function isSafeHrefValue(rawValue: string): boolean {
  const val = rawValue.trim().replace(/[\u0000-\u0020]+/g, "");
  if (!val) return true;
  // Internal SVG fragment reference (e.g. #gradient-1)
  if (val.startsWith("#")) return true;
  // Safe embedded raster images only
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(val)) {
    return true;
  }
  return false;
}

export function sanitizeSvgBuffer(
  buffer: Buffer
): { ok: true; buffer: Buffer } | { ok: false; error: string } {
  if (!buffer || buffer.length === 0) {
    return { ok: false, error: "SVG file is empty." };
  }
  if (buffer.length > MAX_SVG_BYTES) {
    return { ok: false, error: "SVG files must be 5 MB or smaller." };
  }

  let svg = buffer.toString("utf8").replace(/\u0000/g, "");
  if (!/<svg[\s>]/i.test(svg)) {
    return { ok: false, error: "Invalid SVG file." };
  }

  // 1. Strip DOCTYPE / ENTITY (prevents XXE / entity expansion) and xml-stylesheet PIs
  svg = svg
    .replace(/<!DOCTYPE[\s\S]*?(?:\]>|>)/gi, "")
    .replace(/<!ENTITY[\s\S]*?>/gi, "")
    .replace(/<\?xml-stylesheet[\s\S]*?\?>/gi, "");

  // 2. Strip dangerous paired and self-closing elements
  for (const tag of DANGEROUS_PAIRED_TAGS) {
    const pairedRe = new RegExp(
      `<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`,
      "gi"
    );
    const selfClosingRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
    svg = svg.replace(pairedRe, "").replace(selfClosingRe, "");
  }

  // 3. Strip <animate*> / <set> elements that target href / xlink:href / on* attributes
  svg = svg.replace(
    /<(?:animate|animatemotion|animatetransform|set)\b[^>]*attributeName\s*=\s*["']?\s*(?:href|xlink:href|on[a-z]+)\b[^>]*\/?>(?:[\s\S]*?<\/(?:animate|animatemotion|animatetransform|set)\s*>)?/gi,
    ""
  );

  // 4. Sanitize <style> blocks
  svg = svg.replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi,
    (_m, open: string, body: string, close: string) =>
      `${open}${sanitizeCssText(body)}${close}`
  );

  // 5. Strip inline event handler attributes (on*) — double-quoted, single-quoted, or unquoted
  svg = svg
    .replace(/\s+on[a-z0-9_-]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\s+on[a-z0-9_-]+\s*=\s*'[^']*'/gi, "")
    .replace(/\s+on[a-z0-9_-]+\s*=\s*[^\s"'=<>`]+/gi, "");

  // 6. Sanitize inline style="..." attributes
  svg = svg
    .replace(
      /(\s+style\s*=\s*")([^"]*)(")/gi,
      (_m, pre: string, val: string, suf: string) =>
        `${pre}${sanitizeCssText(val)}${suf}`
    )
    .replace(
      /(\s+style\s*=\s*')([^']*)(')/gi,
      (_m, pre: string, val: string, suf: string) =>
        `${pre}${sanitizeCssText(val)}${suf}`
    );

  // 7. Sanitize href / xlink:href / src / action / formaction attributes
  const sanitizeUrlAttr = (
    match: string,
    _prefix: string,
    val: string
  ): string => (isSafeHrefValue(val) ? match : "");

  svg = svg
    .replace(
      /(\s+(?:xlink:)?(?:href|src|action|formaction)\s*=\s*")([^"]*)(")/gi,
      sanitizeUrlAttr
    )
    .replace(
      /(\s+(?:xlink:)?(?:href|src|action|formaction)\s*=\s*')([^']*)(')/gi,
      sanitizeUrlAttr
    )
    .replace(
      /(\s+(?:xlink:)?(?:href|src|action|formaction)\s*=\s*)([^\s"'=<>`]+)/gi,
      sanitizeUrlAttr
    );

  // 8. Final safety check
  if (!/<svg[\s>]/i.test(svg)) {
    return { ok: false, error: "SVG file could not be sanitized." };
  }

  return { ok: true, buffer: Buffer.from(svg, "utf8") };
}
