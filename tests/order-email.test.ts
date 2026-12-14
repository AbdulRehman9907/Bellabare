import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/settings", () => ({ getSettings: async () => ({}) }));
import { templates } from "@/lib/email";
import { cancelWhy } from "@/lib/utils";

const base = { name: "Ayesha", number: 1024, trackUrl: "https://shop.example/track?o=1024&k=x", total: "Rs. 6,000", contactPhone: "+92 300 1112223", shopUrl: "https://shop.example" };

describe("order update emails", () => {
  it("cancelled: says why and that nothing is owed", () => {
    const m = templates.orderStatus({ ...base, status: "CANCELLED", why: cancelWhy("NO_ANSWER", "") });
    expect(m.subject).toBe("Order BB-1024 has been cancelled");
    expect(m.text).toMatch(/Why: We tried to call you/);
    expect(m.text).toMatch(/don't need to pay anything/);
    expect(m.text).toMatch(/\+92 300 1112223/);
    expect(m.html).toMatch(/Why/);
  });
  it("cancelled after paying: promises the refund instead", () => {
    const m = templates.orderStatus({ ...base, status: "CANCELLED", why: "x", alreadyPaid: "Rs. 6,000" });
    expect(m.text).toMatch(/You paid Rs. 6,000.*refund/);
    expect(m.text).not.toMatch(/don't need to pay/);
  });
  it("shipped: tracking number and cash to keep ready", () => {
    const m = templates.orderStatus({ ...base, status: "SHIPPED", courier: "TCS", tracking: "T123" });
    expect(m.subject).toBe("Order BB-1024 is on its way");
    expect(m.text).toMatch(/Courier: TCS[\s\S]*Tracking number: T123[\s\S]*keep Rs. 6,000 ready/);
    expect(m.html).toMatch(/T123/);
  });
  it("confirmed and delivered read naturally", () => {
    expect(templates.orderStatus({ ...base, status: "CONFIRMED" }).subject).toBe("Order BB-1024 is confirmed");
    const d = templates.orderStatus({ ...base, status: "DELIVERED", paid: "Rs. 6,000" });
    expect(d.subject).toBe("Order BB-1024 was delivered");
    expect(d.text).toMatch(/Payment received: Rs. 6,000/);
  });
  it("escapes what staff typed", () => {
    const m = templates.orderStatus({ ...base, status: "CANCELLED", why: cancelWhy("OTHER", "<b>hi</b>") });
    expect(m.html).not.toMatch(/<b>hi/);
  });
});
