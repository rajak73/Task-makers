/**
 * Server-side image validation. Uploaded images are held in memory for the
 * duration of one request and forwarded to Claude; they are never stored.
 */

export const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

/** Claude accepts images up to 5 MB each; we use the same ceiling. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type ImageInput = { mediaType: string; data: string };
export type ValidImage = { mediaType: AllowedImageType; data: string; bytes: number };

export class ImageValidationError extends Error {}

function sniffType(buf: Buffer): AllowedImageType | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 6 && (buf.subarray(0, 6).toString("ascii") === "GIF87a" || buf.subarray(0, 6).toString("ascii") === "GIF89a")) {
    return "image/gif";
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}

/**
 * Validate a base64 image: declared type must be allowed, the decoded size must
 * be within limits, and the file's magic bytes must match the declared type.
 */
export function validateImage(input: ImageInput): ValidImage {
  const mediaType = input.mediaType?.toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.includes(mediaType as AllowedImageType)) {
    throw new ImageValidationError("Unsupported image type. Use PNG, JPEG, WebP or GIF.");
  }
  // Strip an optional data-URL prefix.
  const data = input.data.replace(/^data:[^;]+;base64,/, "");
  if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new ImageValidationError("Image data is not valid base64.");
  }
  // Cheap upper-bound check before decoding.
  if (Math.floor((data.length * 3) / 4) > MAX_IMAGE_BYTES + 3) {
    throw new ImageValidationError("Image is larger than 5 MB.");
  }
  const buf = Buffer.from(data, "base64");
  if (buf.length === 0) throw new ImageValidationError("Image is empty.");
  if (buf.length > MAX_IMAGE_BYTES) throw new ImageValidationError("Image is larger than 5 MB.");

  const sniffed = sniffType(buf);
  if (!sniffed) throw new ImageValidationError("File content is not a recognised image.");
  if (sniffed !== mediaType) {
    throw new ImageValidationError(`File content (${sniffed}) does not match declared type (${mediaType}).`);
  }
  return { mediaType: sniffed, data, bytes: buf.length };
}
