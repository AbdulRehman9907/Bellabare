import { describe, expect, it } from "vitest";
import { fillOrderMessage, whatsappLink } from "@/lib/order-message";
import { homeText } from "@/lib/home-text";

const order = {
  number: 1042, name: "Ayesha  Khan", phone: "0300 1234567", address: "12 Main Blvd, Gulberg", city: "Lahore", total: 4500,
  courierName: "", trackingNumber: "", items: [{ name: "Lawn 3-piece", quantity: 1, color: "Mint", size: "" }, { name: "Cotton 2-piece", quantity: 2 }],
};
const ctx = { storeName: "Bellabare", currency: "Rs.", trackingLink: "https://x.test/track?o=1042&k=abc" };

describe("order WhatsApp messages", () => {
  it("fills in the confirm message", () => {
    const m = fillOrderMessage(homeText().waConfirm, order, ctx);
    expect(m).toContain("Hi Ayesha,");
    expect(m).toContain("BB-1042");
    expect(m).toContain("Lawn 3-piece (Mint), Cotton 2-piece x2");
    expect(m).toContain("Rs. 4,500");
    expect(m).toContain("12 Main Blvd, Gulberg, Lahore");
    expect(m).not.toMatch(/\{[a-zA-Z]+\}/);
  });
  it("names a stand-in courier and leaves unknown words alone", () => {
    expect(fillOrderMessage("{courier} {trackingLink} {oops}", order, ctx)).toBe("our courier https://x.test/track?o=1042&k=abc {oops}");
  });
  it("opens WhatsApp on a Pakistani number and refuses junk", () => {
    expect(whatsappLink("0300-1234567", "Hi & bye")).toBe("https://wa.me/923001234567?text=Hi%20%26%20bye");
    expect(whatsappLink("12", "Hi")).toBeNull();
  });
});
