// Pure pricing rules shared by the checkout preview and the server. The server always recomputes.

export type CouponLike = {
  code: string;
  type: string; // PERCENTAGE | FIXED | FREE_SHIPPING
  value: number;
  minOrder: number;
  maxDiscount: number;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
  usageLimit: number;
  usedCount: number;
};

export type Deal = { active: boolean; productId: string; price: number; endsAt: string; title?: string };

export function couponProblem(c: CouponLike, subtotal: number, now = new Date(), currency = "Rs."): string | null {
  if (!c.isActive) return "This code isn't valid.";
  if (c.startsAt && c.startsAt > now) return "This code isn't active yet.";
  if (c.endsAt && c.endsAt < now) return "This code has expired.";
  if (c.usageLimit > 0 && c.usedCount >= c.usageLimit) return "This code has reached its usage limit.";
  if (c.minOrder > 0 && subtotal < c.minOrder) return `This code needs a minimum order of ${currency} ${c.minOrder.toLocaleString("en-US")}.`;
  return null;
}

export function couponDiscount(c: Pick<CouponLike, "type" | "value" | "maxDiscount">, subtotal: number) {
  if (c.type === "PERCENTAGE") {
    const pct = Math.max(0, Math.min(100, c.value));
    let d = Math.round((subtotal * pct) / 100);
    if (c.maxDiscount > 0) d = Math.min(d, c.maxDiscount);
    return { discount: d, freeShipping: false };
  }
  if (c.type === "FIXED") return { discount: Math.min(subtotal, Math.max(0, c.value)), freeShipping: false };
  if (c.type === "FREE_SHIPPING") return { discount: 0, freeShipping: true };
  return { discount: 0, freeShipping: false };
}

export function shippingFee(subtotalAfterDiscount: number, fee: number, freeOver: number, freeShipping = false) {
  if (freeShipping) return 0;
  if (freeOver > 0 && subtotalAfterDiscount >= freeOver) return 0;
  return fee;
}

/** Puts the real free delivery amount into a message like "Free delivery on orders over Rs. 5,000". */
export function linkFreeDelivery(text: string, amount: string) {
  return text.replace(/(free (?:delivery|shipping)[^.!?\d]*?\b(?:over|above|from)\s+)(?:[^\s\d]{1,4}\s*)?\d(?:[\d,]*\d)?/i, (_m, before: string) => before + amount);
}

export function isDealLive(deal: Deal | null | undefined, now = Date.now()) {
  if (!deal?.active || !deal.productId || !(deal.price > 0)) return false;
  if (!deal.endsAt) return true;
  const end = new Date(deal.endsAt).getTime();
  return isNaN(end) || now <= end;
}

/** Unit price for a product, honouring a live deal only when it is cheaper than the list price. */
export function unitPrice(product: { id: string; price: number }, deal: Deal | null | undefined, now = Date.now()) {
  if (isDealLive(deal, now) && deal!.productId === product.id && deal!.price < product.price) return deal!.price;
  return product.price;
}

export function orderLabel(n: number) {
  return `BB-${n}`;
}
