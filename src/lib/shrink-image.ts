/** Vercel refuses requests over about 4.5 MB, so big photos are resized in the browser before upload. */
export async function shrinkImage(file: File, maxBytes = 1_500_000, maxSide = 2000): Promise<File> {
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
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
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
