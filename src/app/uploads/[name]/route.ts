import { readFile } from "fs/promises";
import path from "path";

const types: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

// Serves admin-uploaded product images from ./storage/uploads (works in dev and production).
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const safe = path.basename(name);
  const ext = safe.split(".").pop()?.toLowerCase() ?? "";
  if (!types[ext]) return new Response("Not found", { status: 404 });
  try {
    const file = await readFile(path.join(process.cwd(), "storage", "uploads", safe));
    return new Response(new Uint8Array(file), {
      headers: { "Content-Type": types[ext], "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
