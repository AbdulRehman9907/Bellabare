import "server-only";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { put } from "@vercel/blob";
import { detectImageType } from "./security";

export const UPLOAD_DIR = path.join(process.cwd(), "storage", "uploads");
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Validates by content (magic bytes), not by name or declared MIME type, and stores under a random name
 * with the extension that matches the real bytes. SVG and anything non-raster is rejected.
 */
export async function saveImage(file: File): Promise<{ url?: string; error?: string }> {
  if (file.size === 0) return { error: "Empty file." };
  if (file.size > MAX_BYTES) return { error: `${file.name} is larger than 5MB.` };
  const buf = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(buf);
  if (!type) return { error: `${file.name} isn't a supported image (JPG, PNG, WebP, GIF or AVIF).` };
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${type}`;

  // On Vercel the disk is read-only and wiped between deploys, so images go to Vercel Blob.
  // Without a Blob token (local development) they fall back to ./storage/uploads.
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`products/${name}`, Buffer.from(buf), {
      access: "public",
      contentType: type === "jpg" ? "image/jpeg" : `image/${type}`,
      addRandomSuffix: false,
    });
    return { url: blob.url };
  }

  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, name), buf);
  return { url: `/uploads/${name}` };
}
