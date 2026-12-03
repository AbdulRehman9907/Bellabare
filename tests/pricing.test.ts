import { describe, expect, it } from "vitest";
import { couponDiscount, couponProblem, isDealLive, linkFreeDelivery, shippingFee, unitPrice, type CouponLike } from "@/lib/pricing";

const base: CouponLike = { code: "X", type: "PERCENTAGE", value: 10, minOrder: 0, maxDiscount: 0, startsAt: null, endsAt: null, isActive: true, usageLimit: 0, usedCount: 0 };

describe("coupons", () => {
  const now = new Date("2026-11-25T12:00:00Z");
  it("validates state, dates, limits and minimum order", () => {
    expect(couponProblem(base, 1000, now)).toBeNull();
    expect(couponProblem({ ...base, isActive: false }, 1000, now)).toMatch(/valid/);
    expect(couponProblem({ ...base, startsAt: new Date("2026-12-01") }, 1000, now)).toMatch(/active yet/);
    expect(couponProblem({ ...base, endsAt: new Date("2026-11-01") }, 1000, now)).toMatch(/expired/);
    expect(couponProblem({ ...base, usageLimit: 5, usedCount: 5 }, 1000, now)).toMatch(/usage limit/);
    expect(couponProblem({ ...base, minOrder: 5000 }, 4999, now)).toMatch(/minimum/);
  });
  it("calculates discounts with caps and never more than the subtotal", () => {
    expect(couponDiscount({ type: "PERCENTAGE", value: 10, maxDiscount: 0 }, 2490).discount).toBe(249);
    expect(couponDiscount({ type: "PERCENTAGE", value: 50, maxDiscount: 500 }, 4000).discount).toBe(500);
    expect(couponDiscount({ type: "PERCENTAGE", value: 500, maxDiscount: 0 }, 1000).discount).toBe(1000);
    expect(couponDiscount({ type: "FIXED", value: 900, maxDiscount: 0 }, 500).discount).toBe(500);
    expect(couponDiscount({ type: "FREE_SHIPPING", value: 0, maxDiscount: 0 }, 500)).toEqual({ discount: 0, freeShipping: true });
  });
});

describe("shipping", () => {
  it("is free over the threshold or with a free-shipping code", () => {
    expect(shippingFee(4999, 250, 5000)).toBe(250);
    expect(shippingFee(5000, 250, 5000)).toBe(0);
    expect(shippingFee(100, 250, 5000, true)).toBe(0);
  });
});

describe("deals", () => {
  const p = { id: "p1", price: 4290 };
  const now = Date.parse("2026-11-25T12:00:00Z");
  const deal = { active: true, productId: "p1", price: 3290, endsAt: "2026-11-26T00:00:00Z" };
  it("applies only while live, to the right product, and only if cheaper", () => {
    expect(unitPrice(p, deal, now)).toBe(3290);
    expect(unitPrice({ id: "p2", price: 4290 }, deal, now)).toBe(4290);
    expect(unitPrice(p, { ...deal, endsAt: "2026-11-24T00:00:00Z" }, now)).toBe(4290);
    expect(unitPrice(p, { ...deal, active: false }, now)).toBe(4290);
    expect(unitPrice(p, { ...deal, price: 9999 }, now)).toBe(4290);
    expect(isDealLive({ ...deal, endsAt: "" }, now)).toBe(true);
  });
});

describe("top bar", () => {
  it("shows the free delivery amount from settings", () => {
    const out = "Free delivery on orders over Rs. 5,000, always in plain packaging";
    expect(linkFreeDelivery("Free delivery on orders over Rs. 6,000, always in plain packaging", "Rs. 5,000")).toBe(out);
    expect(linkFreeDelivery("FREE SHIPPING above 6000!", "Rs. 5,000")).toBe("FREE SHIPPING above Rs. 5,000!");
    expect(linkFreeDelivery("Free delivery over PKR 6,000", "$ 50")).toBe("Free delivery over $ 50");
    for (const same of ["Save Rs. 500 on orders over Rs. 6,000", "Free delivery this week", "Free delivery in 3 days"]) expect(linkFreeDelivery(same, "Rs. 5,000")).toBe(same);
  });
});
