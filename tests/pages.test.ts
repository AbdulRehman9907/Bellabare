import { describe, expect, it } from "vitest";
import { cleanPages, DEFAULT_PAGES, fillIn } from "@/lib/pages";
import type { StoreSettings } from "@/lib/settings";

describe("editable pages", () => {
  it("uses the defaults when nothing is saved", () => {
    expect(cleanPages({})).toEqual(DEFAULT_PAGES);
    expect(cleanPages("junk")).toEqual(DEFAULT_PAGES);
  });
  it("keeps edits, drops empty rows and unsafe links, and limits sizes", () => {
    const p = cleanPages({
      help: {
        title: "",
        faq: [{ q: "Do suits come stitched?", a: "No, all suits are unstitched." }, { q: "", a: "orphan answer" }, "bad"],
        links: [{ label: "Track", href: "/track" }, { label: "Bad", href: "javascript:alert(1)" }, { label: "IG", href: "https://instagram.com/x" }],
      },
      policies: { returns: { title: "Exchanges", sections: [{ title: "Window", text: "x".repeat(5000) }, { title: "", text: "" }] } },
    });
    expect(p.help.title).toBe(DEFAULT_PAGES.help.title);
    expect(p.help.faq).toEqual([{ q: "Do suits come stitched?", a: "No, all suits are unstitched." }]);
    expect(p.help.links.map((l) => l.label)).toEqual(["Track", "IG"]);
    expect(p.policies.returns.title).toBe("Exchanges");
    expect(p.policies.returns.sections).toHaveLength(1);
    expect(p.policies.returns.sections[0].text.length).toBe(1500);
    expect(p.policies.privacy).toEqual(DEFAULT_PAGES.policies.privacy);
  });
  it("lets every question be removed", () => {
    expect(cleanPages({ help: { faq: [], links: [] } }).help.faq).toEqual([]);
  });
  it("fills in details from Settings and leaves unknown words alone", () => {
    const s = { storeName: "Bellabare", contactEmail: "a@b.co", contactPhone: "0300", businessAddress: "Lahore", deliveryTime: "2-4 days", returnDays: 7, shippingFee: 0, freeShippingOver: 0, currency: "PKR" } as unknown as StoreSettings;
    expect(fillIn("Email {email} within {returnDays} days. {deliveryCharges} {nope}", s)).toBe("Email a@b.co within 7 days. Delivery is free on every order. {nope}");
  });
});

describe("size guide tables and support topics", () => {
  it("reads a typed table and skips blank lines", async () => {
    const { tableRows } = await import("@/lib/pages");
    expect(tableRows("Size | Chest\n\nS | 38\r\nM | 40 ")).toEqual([["Size", "Chest"], ["S", "38"], ["M", "40"]]);
    expect(tableRows("")).toEqual([]);
  });
  it("keeps edited topics and never ends up with none", () => {
    expect(cleanPages({ help: { topics: ["Fabric question", " Fabric question ", "", "Other"] } }).help.topics).toEqual(["Fabric question", "Other"]);
    expect(cleanPages({ help: { topics: [] } }).help.topics).toEqual(DEFAULT_PAGES.help.topics);
  });
});

describe("whatsapp numbers", () => {
  it("turns local numbers into the international form", async () => {
    const { whatsappNumber } = await import("@/lib/input");
    expect(whatsappNumber("0300 1234567")).toBe("923001234567");
    expect(whatsappNumber("+92 300-1234567")).toBe("923001234567");
    expect(whatsappNumber("0092 3001234567")).toBe("923001234567");
    expect(whatsappNumber("12345")).toBe("");
    expect(whatsappNumber("javascript:alert(1)")).toBe("");
  });
});
