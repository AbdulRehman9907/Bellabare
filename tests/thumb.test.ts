import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";

vi.mock("server-only", () => ({}));
import { thumbUrl, THUMB_SIDE } from "@/lib/utils";
import { makeThumb } from "@/lib/uploads";

describe("thumbUrl", () => {
  it("points new uploads at their small copy", () => {
    expect(thumbUrl("/uploads/1765100000000-0123456789ab-t.jpg")).toBe("/uploads/1765100000000-0123456789ab-t-sm.webp");
    expect(thumbUrl("https://abc123xyz.public.blob.vercel-storage.com/products/1765100000000-0123456789ab-t.webp"))
      .toBe("https://abc123xyz.public.blob.vercel-storage.com/products/1765100000000-0123456789ab-t-sm.webp");
  });
  it("leaves older uploads, pasted links and placeholders alone", () => {
    for (const u of ["/uploads/1765100000000-0123456789ab.jpg", "https://example.com/products/1765100000000-0123456789ab-t.jpg", "/ph/tee", "https://images.example.com/suit-t.jpg"]) {
      expect(thumbUrl(u)).toBe(u);
    }
    expect(thumbUrl(undefined)).toBeUndefined();
  });
});

describe("makeThumb", () => {
  it("shrinks a big photo to a small WebP that keeps its shape", async () => {
    const big = await sharp({ create: { width: 3000, height: 4000, channels: 3, background: "#b4153a" } }).jpeg({ quality: 95 }).toBuffer();
    const small = await makeThumb(new Uint8Array(big));
    expect(small).not.toBeNull();
    const meta = await sharp(small!).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.height).toBe(THUMB_SIDE);
    expect(meta.width).toBe(600);
  });
  it("never enlarges a small photo", async () => {
    const tiny = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#2b1a25" } }).png().toBuffer();
    const meta = await sharp((await makeThumb(new Uint8Array(tiny)))!).metadata();
    expect([meta.width, meta.height]).toEqual([300, 400]);
  });
  it("gives back null for bytes that aren't a picture", async () => {
    expect(await makeThumb(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
});
