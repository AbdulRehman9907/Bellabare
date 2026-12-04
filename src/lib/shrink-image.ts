/**
 * Photos are resized and compressed in the browser before upload, so shop pages load fast on phones
 * (and Vercel refuses requests over about 4.5 MB). Small photos are left as they are.
 */
export async function shrinkImage(file: File, maxBytes = 350_000, maxSide = 1600): Promise<File> {
  if (file.size <= maxBytes || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff"; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    // WebP is about a third smaller. Browsers that can't make it give back a PNG, so JPEG is used instead
    let blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.82));
    if (blob?.type !== "image/webp") blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    const ext = blob.type === "image/webp" ? ".webp" : ".jpg";
    return new File([blob], file.name.replace(/\.\w+$/, "") + ext, { type: blob.type });
  } catch {
    return file;
  }
}

const MAX_SEND = 4_000_000;

/** Uploads photos one request at a time; one that fails doesn't lose the others. */
export async function uploadPhotos(files: File[], send: (f: FormData) => Promise<{ urls: string[]; error?: string }>) {
  const urls: string[] = [];
  let error: string | undefined;
  for (const original of files) {
    try {
      const file = await shrinkImage(original);
      if (file.size > MAX_SEND) {
        error = `${original.name} is too large. Please use a photo under 4 MB.`;
        continue;
      }
      const fd = new FormData();
      fd.append("files", file);
      const res = await send(fd);
      urls.push(...res.urls);
      if (res.error) error = res.error;
    } catch {
      error = `${original.name} couldn't be uploaded. Please try again.`;
    }
  }
  return { urls, error };
}
