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
