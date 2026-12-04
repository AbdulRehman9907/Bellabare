import { describe, expect, it } from "vitest";
import { homeText, TEXT_LINES } from "@/lib/home-text";

describe("homepage text", () => {
  it("uses saved words, hides optional lines, and never blanks a heading", () => {
    const t = homeText({ catTitle: "My shop", catLink: "", bestTitle: "", unknown: "x" });
    expect(t.catTitle).toBe("My shop");
    expect(t.catLink).toBe("");
    expect(t.bestTitle).toBe("The everyday edit");
    expect(t).not.toHaveProperty("unknown");
  });
  it("has one entry per key and defaults that fit their limit", () => {
    expect(new Set(TEXT_LINES.map(([k]) => k)).size).toBe(TEXT_LINES.length);
    for (const [, l] of TEXT_LINES) expect(l.text.length).toBeLessThanOrEqual(l.max);
  });
});

describe("footer links", () => {
  it("gives every link slot a safe default address", async () => {
    const { isLocalPath } = await import("@/lib/utils");
    for (const [, l] of TEXT_LINES) if (l.link) expect(isLocalPath(l.text)).toBe(true);
  });
  it("accepts only full https web addresses as outside links", async () => {
    const { isWebUrl } = await import("@/lib/utils");
    expect(isWebUrl("https://instagram.com/bellabare")).toBe(true);
    expect(isWebUrl("https://wa.me/923000000000")).toBe(true);
    for (const bad of ["http://instagram.com", "javascript:alert(1)", "//evil.com", "https://", "https://a b.com", 'https://x.com/"onmouseover=', "data:text/html,hi", "/shop"]) {
      expect(isWebUrl(bad)).toBe(false);
    }
  });
});
