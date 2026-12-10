import path from "path";
import sharp from "sharp";

const COMPRESSIBLE_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/tiff",
]);

const COMPRESSIBLE_IMAGE_EXTS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".avif",
  ".tif",
  ".tiff",
]);

export interface OptimizedImageResult {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  fileSize: number;
  optimized: boolean;
}

/**
 * Compresses and resizes uploaded raster images (JPEG, PNG, WebP, AVIF, TIFF)
 * into WebP (max 1920px, quality 80, EXIF-rotated & metadata-stripped).
 *
 * - Skips animated GIFs and non-image files untouched.
 * - Keeps the original file if the compressed output isn't smaller.
 * - Falls back safely to the original buffer on any sharp error.
 */
export async function optimizeUploadedImage(params: {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  maxDimension?: number;
  quality?: number;
}): Promise<OptimizedImageResult> {
  const {
    buffer,
    mimeType,
    fileName,
    maxDimension = 1920,
    quality = 80,
  } = params;

  const lowerMime = (mimeType || "").toLowerCase();
  const ext = path.extname(fileName || "").toLowerCase();

  // Never touch animated GIFs or non-image attachments
  if (
    lowerMime === "image/gif" ||
    ext === ".gif" ||
    (!COMPRESSIBLE_IMAGE_MIMES.has(lowerMime) &&
      !COMPRESSIBLE_IMAGE_EXTS.has(ext))
  ) {
    return {
      buffer,
      mimeType: mimeType || "application/octet-stream",
      fileName,
      fileSize: buffer.length,
      optimized: false,
    };
  }

  try {
    const compressed = await sharp(buffer, { failOn: "none" })
      .rotate() // Auto-orient from EXIF and strip EXIF/GPS metadata
      .resize({
        width: maxDimension,
        height: maxDimension,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality, effort: 4 })
      .toBuffer();

    // Only swap in the compressed version if it actually saves bytes
    if (compressed.length > 0 && compressed.length < buffer.length) {
      const baseName = ext
        ? fileName.slice(0, fileName.length - ext.length)
        : fileName;
      return {
        buffer: compressed,
        mimeType: "image/webp",
        fileName: `${baseName || "image"}.webp`,
        fileSize: compressed.length,
        optimized: true,
      };
    }
  } catch (err) {
    console.warn("Image compression skipped, keeping original:", err);
  }

  return {
    buffer,
    mimeType: mimeType || "application/octet-stream",
    fileName,
    fileSize: buffer.length,
    optimized: false,
  };
}
