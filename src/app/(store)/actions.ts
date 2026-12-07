"use server";

import type { Prisma } from "@prisma/client";
import { cookies } from "next/headers";
import { revalidatePath, revalidateTag } from "next/cache";
import { STORE_TAG } from "@/lib/store-tag";
import { z } from "zod";
import { db } from "@/lib/db";
import { forSale } from "@/lib/catalog";
import { getPages } from "@/lib/pages";
import { pickTopic } from "@/lib/support-topics";
import { getCustomer } from "@/lib/auth";
import { getSettings, getStorefront } from "@/lib/settings";
import { couponDiscount, couponProblem, orderLabel, shippingFee, unitPrice } from "@/lib/pricing";
import { limit } from "@/lib/rate-limit";
import { checkoutSchema, emailSchema, fd, firstError, reviewSchema, supportSchema } from "@/lib/validation";
import { sendEmailLater, siteUrl, templates } from "@/lib/email";
import { formatPrice, productColors, productImages, productSizes } from "@/lib/utils";
import { firstName, isBot, oneLine, wholeNumber } from "@/lib/input";
import { lockOrders, ORDER_TX } from "@/lib/order-lock";
import { alertLowStock, alertNewOrder, alertSupport } from "@/lib/notify";
import { sha256 } from "@/lib/security";
import { unsubscribeEmail } from "@/lib/unsubscribe";
import { trackToken } from "@/lib/order-access";

type Result = { ok: boolean; message: string } | null;

/* ---------- Newsletter ---------- */

export async function subscribe(_: Result, formData: FormData): Promise<Result> {
  const limited = (await limit("newsletter")) ?? (await limit("newsletterDay"));
  if (limited) return { ok: false, message: limited };
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { ok: false, message: "Please enter a valid email." };
  // Bots are told it worked, so they don't try again another way
  if (isBot(formData)) return { ok: true, message: "Thank you — you're on the list." };
  await db.subscriber.upsert({ where: { email: parsed.data }, update: {}, create: { email: parsed.data } });
  return { ok: true, message: "Thank you — you're on the list." };
}

/* ---------- Coupons ---------- */

async function customerCouponUses(code: string, who: { email: string; phone?: string; userId?: string | null }, client: Prisma.TransactionClient = db) {
  const or: object[] = [{ email: who.email.toLowerCase() }];
  if (who.userId) or.push({ userId: who.userId });
  const digits = (who.phone ?? "").replace(/\D/g, "").slice(-10);
  if (digits.length === 10) or.push({ phone: { endsWith: digits } });
  return client.order.count({ where: { couponCode: code, status: { not: "CANCELLED" }, OR: or } });
}

export type CouponPreview = { ok: true; code: string; type: string; value: number; maxDiscount: number; discount: number; freeShipping: boolean; label: string } | { ok: false; message: string };

/** Preview only — the real discount is recalculated inside placeOrder. */
export async function checkCoupon(input: { code: string; subtotal: number }): Promise<CouponPreview> {
  const limited = await limit("coupon");
  if (limited) return { ok: false, message: limited };
  const code = oneLine(input?.code).toUpperCase().slice(0, 40);
  if (!code) return { ok: false, message: "Enter a code." };
  const [coupon, settings] = await Promise.all([db.coupon.findUnique({ where: { code } }), getSettings()]);
  if (!coupon) return { ok: false, message: "This code isn't valid." };
  const subtotal = wholeNumber(input?.subtotal) ?? 0;
  const problem = couponProblem(coupon, subtotal, new Date(), settings.currency);
  if (problem) return { ok: false, message: problem };
  // Only for your own account. Answering for any email typed in would tell strangers who has shopped here
  const customer = await getCustomer();
  if (customer && coupon.perCustomerLimit > 0 && (await customerCouponUses(code, { email: customer.email, userId: customer.id })) >= coupon.perCustomerLimit) {
    return { ok: false, message: "You've already used this code." };
  }
  const { discount, freeShipping } = couponDiscount(coupon, subtotal);
  const label = coupon.type === "PERCENTAGE" ? `${coupon.value}% off` : coupon.type === "FIXED" ? `${formatPrice(coupon.value, settings.currency)} off` : "Free delivery";
  return { ok: true, code, type: coupon.type, value: coupon.value, maxDiscount: coupon.maxDiscount, discount, freeShipping, label };
}

/** Today's price for each product in a bag. The bag lives in the browser and remembers the price from when it was added. */
export async function bagPrices(input: unknown): Promise<Record<string, number>> {
  const ids = z.array(z.string().min(1).max(40)).max(50).safeParse(input);
  if (!ids.success || !ids.data.length) return {};
  const [storefront, products] = await Promise.all([
    getStorefront(),
    db.product.findMany({ where: { id: { in: ids.data }, ...forSale }, select: { id: true, price: true } }),
  ]);
  return Object.fromEntries(products.map((p) => [p.id, unitPrice(p, storefront.deal)]));
}

/* ---------- Checkout ---------- */

// Stock is held until we call to confirm, so one person can't keep adding orders that nobody has confirmed
const MAX_WAITING = 5;
const WAITING_DAYS = 3;

export async function placeOrder(input: unknown): Promise<{ ok: true; id: string } | { ok: false; message: string; prices?: Record<string, number> }> {
  const limited = await limit("checkout");
  if (limited) return { ok: false, message: limited };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const [settings, storefront, customerUser] = await Promise.all([getSettings(), getStorefront(), getCustomer()]);
  const data = { ...parsed.data, ...(customerUser ? { email: customerUser.email } : {}) };
  const products = await db.product.findMany({ where: { id: { in: data.items.map((i) => i.productId) }, ...forSale } });

  // Merge quantities per product so stock is validated correctly across sizes/colours
  const needed = new Map<string, number>();
  for (const it of data.items) needed.set(it.productId, (needed.get(it.productId) ?? 0) + it.quantity);
  for (const [id, qty] of needed) {
    const p = products.find((x) => x.id === id);
    if (!p) return { ok: false, message: "An item in your bag is no longer available. Please remove it." };
    if (p.stock < qty) return { ok: false, message: p.stock <= 0 ? `“${p.name}” just sold out.` : `Only ${p.stock} left of “${p.name}”. Please update your bag.` };
  }
  // The bag lives in the browser, so it can hold a size or colour we don't sell (any more)
  for (const it of data.items) {
    const p = products.find((x) => x.id === it.productId)!;
    const sizes = productSizes(p.sizes).map(oneLine);
    const colors = productColors(p.colors).map((c) => oneLine(c.name));
    if ((sizes.length ? !sizes.includes(it.size) : it.size) || (colors.length ? !colors.includes(it.color) : it.color)) {
      return { ok: false, message: `“${p.name}” isn't available in ${[it.color, it.size].filter(Boolean).join(", ") || "that option"} any more. Please remove it from your bag and choose again.` };
    }
  }

  // Prices come from the database (and a live deal), never from the browser
  const items = data.items.map((it) => {
    const p = products.find((x) => x.id === it.productId)!;
    return {
      productId: p.id,
      name: p.name,
      image: productImages(p.images)[0] ?? "",
      size: it.size,
      color: it.color,
      price: unitPrice(p, storefront.deal),
      costPrice: p.costPrice,
      quantity: it.quantity,
    };
  });
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const costTotal = items.reduce((s, i) => s + i.costPrice * i.quantity, 0);

  let discount = 0;
  let freeShip = false;
  let couponCode = "";
  let couponId: string | null = null;
  let couponLimit = 0;
  let perCustomer = 0;
  if (data.couponCode) {
    const code = data.couponCode.toUpperCase();
    const coupon = await db.coupon.findUnique({ where: { code } });
    if (!coupon) return { ok: false, message: "That coupon code isn't valid." };
    const problem = couponProblem(coupon, subtotal, new Date(), settings.currency);
    if (problem) return { ok: false, message: problem };
    if (coupon.perCustomerLimit > 0) {
      const used = await customerCouponUses(code, { email: data.email, phone: data.phone, userId: customerUser?.id });
      if (used >= coupon.perCustomerLimit) return { ok: false, message: "You've already used this coupon." };
    }
    ({ discount, freeShipping: freeShip } = couponDiscount(coupon, subtotal));
    couponCode = code;
    couponId = coupon.id;
    couponLimit = coupon.usageLimit;
    perCustomer = coupon.perCustomerLimit;
  }

  const shipping = shippingFee(subtotal - discount, settings.shippingFee, settings.freeShippingOver, freeShip);
  const total = subtotal - discount + shipping;
  // A price changed (a sale or deal ended) since the bag was filled: never charge more, or less, than the total they saw
  if (data.expectedTotal !== undefined && data.expectedTotal !== total) {
    return {
      ok: false,
      message: `A price in your bag has changed, so the total is now ${formatPrice(total, settings.currency)}. We've updated your bag. Please check it and place your order again.`,
      prices: Object.fromEntries(items.map((i) => [i.productId, i.price])),
    };
  }

  const tooMany = await limit("checkoutDay");
  if (tooMany) return { ok: false, message: tooMany };

  // Signed in: only your own orders count, so a stranger who types your email can't stop you ordering
  const mine: Prisma.OrderWhereInput = customerUser
    ? { userId: customerUser.id }
    : { userId: null, OR: [{ email: data.email }, { phone: { endsWith: data.phone.slice(-10) } }] };

  try {
    const order = await db.$transaction(async (tx) => {
      await lockOrders(tx);
      const waiting = await tx.order.count({ where: { AND: mine, status: "PENDING", source: "WEB", createdAt: { gt: new Date(Date.now() - WAITING_DAYS * 24 * 60 * 60_000) } } });
      if (waiting >= MAX_WAITING) throw new Error("WAITING");
      // Atomic stock decrement: fails if another order took the last units in the meantime
      for (const [id, qty] of needed) {
        const res = await tx.product.updateMany({ where: { id, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
        if (res.count === 0) throw new Error("STOCK");
      }
      if (couponId) {
        const res = await tx.coupon.updateMany({
          where: { id: couponId, ...(couponLimit > 0 ? { usedCount: { lt: couponLimit } } : {}) },
          data: { usedCount: { increment: 1 } },
        });
        if (res.count === 0) throw new Error("COUPON");
        // Checked again under the lock, so two orders sent at once can't both use it
        if (perCustomer > 0 && (await customerCouponUses(couponCode, { email: data.email, phone: data.phone, userId: customerUser?.id }, tx)) >= perCustomer) throw new Error("COUPON_USED");
      }
      const customer = await tx.customer.upsert({
        where: { email: data.email },
        // Anyone can type an email, so only its signed-in owner may change what we already have
        update: customerUser ? { name: data.name, phone: data.phone, city: data.city } : {},
        create: { name: data.name, email: data.email, phone: data.phone, city: data.city },
      });
      const last = await tx.order.findFirst({ orderBy: { number: "desc" }, select: { number: true } });
      return tx.order.create({
        data: {
          number: (last?.number ?? 1000) + 1,
          customerId: customer.id,
          userId: customerUser?.id ?? null,
          name: data.name,
          email: data.email,
          phone: data.phone,
          address: data.address,
          city: data.city,
          postalCode: data.postalCode,
          notes: data.notes,
          subtotal,
          discount,
          couponCode,
          shipping,
          total,
          costTotal,
          items: { create: items },
        },
      });
    }, ORDER_TX);

    // Remember this order in the browser that placed it, so its confirmation page can show full details
    (await cookies()).set("bb_last_order", `${order.id}.${trackToken(order.id)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24, path: "/" });

    const mail = templates.orderPlaced({
      name: firstName(data.name),
      number: order.number,
      total: formatPrice(total, settings.currency),
      trackUrl: `${siteUrl()}/track?o=${order.number}&k=${trackToken(order.id)}`,
    });
    sendEmailLater({ to: data.email, ...mail });
    alertNewOrder({ id: order.id, number: order.number, name: data.name, city: data.city, total: formatPrice(total, settings.currency), items });
    alertLowStock(items);
    // Ordering as a guest counts too: no reminder about a bag that was just bought
    await db.savedBag.updateMany({ where: { OR: [{ userId: customerUser?.id ?? "" }, { user: { email: data.email } }] }, data: { count: 0, hash: "" } }).catch(() => {});
    revalidateTag(STORE_TAG);
    revalidatePath("/admin", "layout");
    return { ok: true, id: order.id };
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === "STOCK") return { ok: false, message: "Some items sold out while you were checking out. Please review your bag." };
    if (msg === "COUPON") return { ok: false, message: "That coupon just reached its usage limit." };
    if (msg === "COUPON_USED") return { ok: false, message: "You've already used this coupon." };
    if (msg === "WAITING") return { ok: false, message: `You already have ${MAX_WAITING} orders waiting for our call. Please wait for it, or contact us to order more.` };
    console.error("[checkout]", e);
    return { ok: false, message: "We couldn't place your order. Please try again." };
  }
}

/* ---------- Reviews ---------- */

export async function submitReview(_: Result, formData: FormData): Promise<Result> {
  const limited = (await limit("review")) ?? (await limit("reviewDay"));
  if (limited) return { ok: false, message: limited };
  const parsed = reviewSchema.safeParse(fd(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  if (isBot(formData)) return { ok: true, message: "Thank you! Your review will appear once we've checked it." };
  const r = parsed.data;

  const product = await db.product.findUnique({ where: { id: r.productId }, select: { id: true, slug: true, active: true } });
  if (!product?.active) return { ok: false, message: "Product not found." };

  const user = await getCustomer();
  const verified =
    !!user &&
    (await db.orderItem.count({
      where: { productId: product.id, order: { status: "DELIVERED", OR: [{ userId: user.id }, { email: user.email }] } },
    })) > 0;

  const saved = await db.$transaction(async (tx) => {
    if (user) {
      // One at a time per person and product, so sending it many times at once still saves one
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(424202, hashtext(${`${user.id}:${product.id}`}))`;
      if (await tx.review.findFirst({ where: { productId: product.id, userId: user.id }, select: { id: true } })) return false;
    }
    await tx.review.create({
      data: { productId: product.id, userId: user?.id ?? null, name: user ? user.name : r.name, rating: r.rating, title: r.title, comment: r.comment, verified, approved: false },
    });
    return true;
  });
  if (!saved) return { ok: false, message: "You've already reviewed this product." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Thank you! Your review will appear once we've checked it." };
}

/* ---------- Support ---------- */

export async function sendSupport(_: Result, formData: FormData): Promise<Result> {
  const limited = (await limit("support")) ?? (await limit("supportDay"));
  if (limited) return { ok: false, message: limited };
  const parsed = supportSchema.safeParse(fd(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  if (isBot(formData)) return { ok: true, message: "Message received. We usually reply within one working day." };
  const data = { ...parsed.data, subject: pickTopic(parsed.data.subject, (await getPages()).help.topics) };
  await db.supportMessage.create({ data });
  alertSupport(data);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Message received. We usually reply within one working day." };
}

/* ---------- Bag reminder ---------- */

/** Notes that a signed-in customer has something in their bag. Which products stays in their browser. */
export async function noteBag(input: unknown): Promise<void> {
  const user = await getCustomer();
  if (!user || (await limit("bag", user.id))) return;
  const bag = z.array(z.object({ key: z.string().max(200), quantity: z.number().int().min(1).max(10) })).max(50).safeParse(input);
  if (!bag.success) return;
  const count = bag.data.reduce((n, i) => n + i.quantity, 0);
  if (!count) {
    // Kept (not deleted) so refilling the bag can't reset the 14-day gap between reminders
    await db.savedBag.updateMany({ where: { userId: user.id }, data: { count: 0, hash: "" } });
    return;
  }
  const hash = sha256(JSON.stringify(bag.data));
  const saved = await db.savedBag.findUnique({ where: { userId: user.id } });
  if (saved?.hash === hash) return; // just opening the site again isn't a change
  const data = { hash, count, changedAt: new Date() };
  await db.savedBag.upsert({ where: { userId: user.id }, update: data, create: { userId: user.id, ...data } });
}

export async function unsubscribe(_: Result, f: FormData): Promise<Result> {
  const limited = await limit("newsletter", "unsubscribe");
  if (limited) return { ok: false, message: limited };
  const email = await unsubscribeEmail(String(f.get("t") ?? ""), String(f.get("id") ?? ""), String(f.get("k") ?? ""));
  if (!email) return { ok: false, message: "This link isn't valid." };
  await db.emailOptOut.upsert({ where: { email }, update: {}, create: { email } });
  return { ok: true, message: "Done. We won't send you these emails again." };
}
