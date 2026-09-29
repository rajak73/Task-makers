"use client";

export const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const MAX_BYTES = 5 * 1024 * 1024;

export type SelectedImage = { name: string; mediaType: string; data: string; previewUrl: string; size: number };

export function checkFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return "Unsupported file type. Use PNG, JPEG, WebP or GIF.";
  if (file.size > MAX_BYTES) return "Image is larger than 5 MB.";
  return null;
}

export function readImage(file: File): Promise<SelectedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.onload = () => {
      const dataUrl = String(reader.result);
      resolve({
        name: file.name,
        mediaType: file.type,
        data: dataUrl.slice(dataUrl.indexOf(",") + 1),
        previewUrl: dataUrl,
        size: file.size,
      });
    };
    reader.readAsDataURL(file);
  });
}

export function toPayload(img: SelectedImage | null) {
  return img ? { mediaType: img.mediaType, data: img.data } : null;
}
