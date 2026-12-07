import "server-only";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { put } from "@vercel/blob";
import { detectImageType } from "./security";
import { THUMB_SIDE } from "./utils";

export const UPLOAD_DIR = path.join(process.cwd(), "storage", "uploads");
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Validates by content (magic bytes), not by name or declared MIME type, and stores under a random name
 * with the extension that matches the real bytes. SVG and anything non-raster is rejected.
 */
/** Small copy for the shop grid, cart and lists: about 50 KB instead of about 250 KB. Null if it can't be made. */
export async function makeThumb(buf: Uint8Array): Promise<Buffer | null> {
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(buf, { failOn: "none" })
      .rotate() // follow the phone's orientation tag
      .resize({ width: THUMB_SIDE, height: THUMB_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
  } catch (e) {
    console.error("[uploads] small copy failed", (e as Error).message);
    return null;
  }
}

async function store(name: string, data: Uint8Array, contentType: string) {
  // On Vercel the disk is read-only and wiped between deploys, so images go to Vercel Blob.
  // Without a Blob token (local development) they fall back to ./storage/uploads.
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`products/${name}`, Buffer.from(data), { access: "public", contentType, addRandomSuffix: false });
    return blob.url;
  }
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, name), data);
  return `/uploads/${name}`;
}

/**
 * Validates by content (magic bytes), not by name or declared MIME type, and stores under a random name
 * with the extension that matches the real bytes. SVG and anything non-raster is rejected.
 * A small copy is saved next to it; the "-t" in the name tells thumbUrl() that the copy exists.
 */
export async function saveImage(file: File): Promise<{ url?: string; error?: string }> {
  if (file.size === 0) return { error: "Empty file." };
  if (file.size > MAX_BYTES) return { error: `${file.name} is larger than 5MB.` };
  const buf = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(buf);
  if (!type) return { error: `${file.name} isn't a supported image (JPG, PNG, WebP, GIF or AVIF).` };
  const base = `${Date.now()}-${randomBytes(6).toString("hex")}`;
  const small = await makeThumb(buf);
  if (small) await store(`${base}-t-sm.webp`, small, "image/webp");
  const url = await store(`${base}${small ? "-t" : ""}.${type}`, buf, type === "jpg" ? "image/jpeg" : `image/${type}`);
  return { url };
}
