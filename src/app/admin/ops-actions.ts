"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assignableRoles, canManage } from "@/lib/permissions";
import { passwordError, PK_PHONE_RE, normalizePhone } from "@/lib/security";
import { DEFAULT_STOREFRONT, getSettings, type Storefront } from "@/lib/settings";
import { homeText, TEXT_LINES } from "@/lib/home-text";
import { shippingFee } from "@/lib/pricing";
import { sendEmail, sendEmailLater, siteUrl, templates } from "@/lib/email";
import { alertLowStock } from "@/lib/notify";
import { trackToken } from "@/lib/order-access";
import { recomputeRating } from "@/lib/ratings";
import { lockOrders, ORDER_TX } from "@/lib/order-lock";
import { formatPrice, isLocalPath, productImages } from "@/lib/utils";

export type OpState = { ok?: boolean; error?: string; message?: string } | null;
const s = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const n = (f: FormData, k: string) => {
  const v = s(f, k);
  return v === "" ? 0 : Math.max(0, Math.round(Number(v)) || 0);
};

/* ================= Coupons ================= */

export async function saveCoupon(_: OpState, f: FormData): Promise<OpState> {
  const actor = await requireStaff("coupons");
  const id = s(f, "id");
  const code = s(f, "code", 40).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const type = s(f, "type");
  if (code.length < 3) return { error: "Code must be at least 3 letters or numbers." };
  if (!["PERCENTAGE", "FIXED", "FREE_SHIPPING"].includes(type)) return { error: "Choose a discount type." };
  const value = n(f, "value");
  if (type === "PERCENTAGE" && (value < 1 || value > 90)) return { error: "Percentage must be between 1 and 90." };
  if (type === "FIXED" && value < 1) return { error: "Enter a discount amount." };
  const startsAt = s(f, "startsAt") ? new Date(s(f, "startsAt")) : null;
  const endsAt = s(f, "endsAt") ? new Date(s(f, "endsAt")) : null;
  if (startsAt && endsAt && endsAt <= startsAt) return { error: "End date must be after the start date." };
  if (await db.coupon.findFirst({ where: { code, NOT: id ? { id } : undefined } })) return { error: "That code already exists." };

  const data = {
    code,
    description: s(f, "description", 160),
    type,
    value: type === "FREE_SHIPPING" ? 0 : value,
    minOrder: n(f, "minOrder"),
    maxDiscount: type === "PERCENTAGE" ? n(f, "maxDiscount") : 0,
    startsAt,
    endsAt,
    isActive: f.get("isActive") === "on",
    isPublic: f.get("isPublic") === "on",
    perCustomerLimit: n(f, "perCustomerLimit"),
    usageLimit: n(f, "usageLimit"),
  };
  if (id) await db.coupon.update({ where: { id }, data });
  else await db.coupon.create({ data });
  await audit(actor, id ? "coupon.update" : "coupon.create", code);
  revalidatePath("/admin/coupons");
  return { ok: true, message: id ? `${code} updated.` : `${code} created.` };
}

export async function toggleCoupon(id: string) {
  const actor = await requireStaff("coupons");
  const c = await db.coupon.findUniqueOrThrow({ where: { id } });
  await db.coupon.update({ where: { id }, data: { isActive: !c.isActive } });
  await audit(actor, "coupon.toggle", c.code, String(!c.isActive));
  revalidatePath("/admin/coupons");
}

export async function deleteCoupon(id: string) {
  const actor = await requireStaff("coupons");
  const c = await db.coupon.delete({ where: { id } });
  await audit(actor, "coupon.delete", c.code);
  revalidatePath("/admin/coupons");
}

/* ================= Storefront (homepage & essentials) ================= */

const safeHref = (v: string) => (isLocalPath(v) ? v : "/shop");
const safeImg = (v: string) => (v === "" || v.startsWith("/") || v.startsWith("https://") ? v : "");

export async function saveStorefront(_: OpState, f: FormData): Promise<OpState> {
  const actor = await requireStaff("storefront");
  const banners = [0, 1].map((i) => ({
    eyebrow: s(f, `b${i}_eyebrow`, 60),
    title: s(f, `b${i}_title`, 80),
    desc: s(f, `b${i}_desc`, 160),
    image: safeImg(s(f, `b${i}_image`, 500)),
    href: safeHref(s(f, `b${i}_href`, 200)),
    button: s(f, `b${i}_button`, 30),
  })).filter((b) => b.title);

  const dealProductId = s(f, "deal_productId", 40);
  const dealPrice = n(f, "deal_price");
  const dealActive = f.get("deal_active") === "on";
  if (dealActive) {
    const p = await db.product.findUnique({ where: { id: dealProductId } });
    if (!p) return { error: "Choose a product for the deal." };
    if (dealPrice <= 0 || dealPrice >= p.price) return { error: `Deal price must be below the normal price (${p.price}).` };
  }

  const sf: Storefront = {
    promoBar: { show: f.get("promo_show") === "on", text: s(f, "promo_text", 140), code: s(f, "promo_code", 40).toUpperCase() },
    hero: {
      headline: s(f, "hero_headline", 100) || DEFAULT_STOREFRONT.hero.headline,
      desc: s(f, "hero_desc", 300),
      ctaText: s(f, "hero_ctaText", 30),
      ctaHref: safeHref(s(f, "hero_ctaHref", 200)),
      secondaryText: s(f, "hero_secondaryText", 30),
      secondaryHref: safeHref(s(f, "hero_secondaryHref", 200)),
      image: safeImg(s(f, "hero_image", 500)),
      imageAlt: s(f, "hero_imageAlt", 120),
    },
    banners,
    showBanners: f.get("showBanners") === "on",
    deal: { active: dealActive, productId: dealProductId, price: dealPrice, endsAt: s(f, "deal_endsAt") ? new Date(s(f, "deal_endsAt")).toISOString() : "", title: s(f, "deal_title", 60) },
    trust: [0, 1, 2, 3].map((i) => s(f, `trust${i}`, 60)).filter(Boolean),
    dealButton: s(f, "dealButton", 30),
    text: homeText(Object.fromEntries(TEXT_LINES.map(([key, l]) => {
      const v = s(f, `text_${key}`, l.max);
      return [key, l.link && v && !isLocalPath(v) ? l.text : v];
    }))),
  };
  await db.setting.upsert({ where: { key: "storefront" }, update: { value: JSON.stringify(sf) }, create: { key: "storefront", value: JSON.stringify(sf) } });
  await audit(actor, "storefront.update");
  revalidatePath("/", "layout");
  return { ok: true, message: "Homepage updated." };
}

/* ================= Reviews ================= */

export async function moderateReview(id: string, approved: boolean) {
  const actor = await requireStaff("reviews");
  const r = await db.review.update({ where: { id }, data: { approved }, include: { product: { select: { slug: true, name: true } } } });
  await recomputeRating(r.productId);
  await audit(actor, approved ? "review.show" : "review.hide", r.product.name, r.name);
  revalidatePath("/admin/reviews");
  revalidatePath(`/product/${r.product.slug}`);
}

export async function deleteReview(id: string) {
  const actor = await requireStaff("reviews");
  const r = await db.review.delete({ where: { id }, include: { product: { select: { slug: true, name: true } } } });
  await recomputeRating(r.productId);
  await audit(actor, "review.delete", r.product.name, r.name);
  revalidatePath("/admin/reviews");
  revalidatePath(`/product/${r.product.slug}`);
}

/* ================= Support inbox ================= */

export async function setSupportStatus(id: string, status: string) {
  const actor = await requireStaff("support");
  if (!["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].includes(status)) return;
  const m = await db.supportMessage.update({ where: { id }, data: { status } });
  await audit(actor, "support.status", m.subject, status);
  revalidatePath("/admin/support");
}

export async function addSupportNote(_: OpState, f: FormData): Promise<OpState> {
  const actor = await requireStaff("support");
  const id = s(f, "id", 40);
  const note = s(f, "note", 2000);
  if (!note) return { error: "Write a note first." };
  await db.supportNote.create({ data: { messageId: id, author: `${actor.name} (${actor.role.toLowerCase()})`, note } });
  await db.supportMessage.update({ where: { id }, data: { status: "IN_PROGRESS" } });
  revalidatePath("/admin/support");
  return { ok: true, message: "Note added." };
}

/** Emails the customer. Saved in the thread only once the email has gone out. */
export async function replySupport(_: OpState, f: FormData): Promise<OpState> {
  const actor = await requireStaff("support");
  const id = s(f, "id", 40);
  const reply = s(f, "note", 4000);
  if (!reply) return { error: "Write a reply first." };
  const m = await db.supportMessage.findUnique({ where: { id } });
  if (!m) return { error: "That message no longer exists." };
  if (!(await sendEmail({ to: m.email, ...templates.supportReply({ name: m.name.split(" ")[0], subject: m.subject, reply, original: m.message }) }))) {
    return { error: "The email couldn't be sent. Nothing was saved, so please try again." };
  }
  await db.supportNote.create({ data: { messageId: id, author: `${actor.name} (${actor.role.toLowerCase()})`, note: reply, isReply: true } });
  if (m.status === "OPEN") await db.supportMessage.update({ where: { id }, data: { status: "IN_PROGRESS" } });
  await audit(actor, "support.reply", m.subject);
  revalidatePath("/admin/support");
  return { ok: true, message: "Reply sent." };
}

export async function deleteSupport(id: string) {
  const actor = await requireStaff("support");
  const m = await db.supportMessage.delete({ where: { id } });
  await audit(actor, "support.delete", m.subject);
  revalidatePath("/admin/support");
}

/* ================= Team ================= */

export async function createStaff(_: OpState, f: FormData): Promise<OpState> {
  const actor = await requireStaff("team");
  const name = s(f, "name", 80);
  const email = s(f, "email", 160).toLowerCase();
  const role = s(f, "role");
  const password = String(f.get("password") ?? "");
  if (!name) return { error: "Name is required." };
  if (!z.string().email().safeParse(email).success) return { error: "Enter a valid email." };
  if (!assignableRoles(actor.role).includes(role as "ADMIN" | "EMPLOYEE")) return { error: "You can't create that role." };
  const err = passwordError(password);
  if (err) return { error: err };
  if (await db.user.findUnique({ where: { email } })) return { error: "That email is already registered." };
  await db.user.create({ data: { name, email, role, isVerified: true, createdById: actor.id, password: await bcrypt.hash(password, 12) } });
  await audit(actor, "team.create", email, role);
  revalidatePath("/admin/team");
  return { ok: true, message: `${name} added as ${role.toLowerCase()}.` };
}

export async function updateStaff(_: OpState, f: FormData): Promise<OpState> {
  const actor = await requireStaff("team");
  const target = await db.user.findUnique({ where: { id: s(f, "id", 40) } });
  if (!target) return { error: "User not found." };
  if (!canManage(actor, target)) return { error: "You don't have permission to change this account." };
  const role = s(f, "role");
  if (role && !assignableRoles(actor.role).includes(role as "ADMIN" | "EMPLOYEE")) return { error: "You can't assign that role." };
  const password = String(f.get("password") ?? "");
  if (password) {
    const err = passwordError(password);
    if (err) return { error: err };
  }
  const roleChanged = role && role !== target.role;
  await db.user.update({
    where: { id: target.id },
    data: {
      name: s(f, "name", 80) || target.name,
      ...(role ? { role } : {}),
      ...(password ? { password: await bcrypt.hash(password, 12) } : {}),
      // Role or password change revokes existing sessions
      ...(roleChanged || password ? { tokenVersion: { increment: 1 }, resetHash: null, resetExpiresAt: null } : {}),
    },
  });
  await audit(actor, "team.update", target.email, [roleChanged && `role ${target.role}→${role}`, password && "password reset"].filter(Boolean).join(", "));
  revalidatePath("/admin/team");
  return { ok: true, message: "Saved." };
}

export async function setUserActive(id: string, active: boolean): Promise<OpState> {
  const actor = await requireStaff(undefined);
  const target = await db.user.findUnique({ where: { id } });
  if (!target) return { error: "User not found." };
  const isCustomer = target.role === "CUSTOMER";
  // Customers: admins and up. Staff: Aura's canManage rules.
  if (isCustomer ? !["SUPERADMIN", "ADMIN"].includes(actor.role) : !canManage(actor, target)) return { error: "You don't have permission to do that." };
  await db.user.update({ where: { id }, data: { isActive: active, ...(active ? {} : { tokenVersion: { increment: 1 }, resetHash: null, resetExpiresAt: null }) } });
  await audit(actor, active ? "user.activate" : "user.deactivate", target.email);
  revalidatePath("/admin/team");
  revalidatePath("/admin/customers");
  return { ok: true };
}

/* ================= Orders ================= */

export async function updateShipment(_: OpState, f: FormData): Promise<OpState> {
  const actor = await requireStaff("orders");
  const id = s(f, "id", 40);
  const courierUrl = s(f, "courierUrl", 300);
  if (courierUrl && !/^https:\/\//.test(courierUrl)) return { error: "Courier link must start with https://" };
  const before = await db.order.findUniqueOrThrow({ where: { id }, select: { trackingNumber: true } });
  const o = await db.order.update({
    where: { id },
    data: { courierName: s(f, "courierName", 60), trackingNumber: s(f, "trackingNumber", 60), courierUrl, notes: s(f, "notes", 500) },
  });
  await audit(actor, "order.shipment", `BB-${o.number}`, `${o.courierName} ${o.trackingNumber}`);
  revalidatePath(`/admin/orders/${id}`);
  // Before shipping, the "shipped" email carries the tracking number instead
  if (o.status === "SHIPPED" && o.trackingNumber && o.trackingNumber !== before.trackingNumber) {
    sendEmailLater({
      to: o.email,
      ...templates.tracking({
        name: o.name.split(" ")[0], number: o.number, courier: o.courierName, tracking: o.trackingNumber, courierUrl: o.courierUrl,
        trackUrl: `${siteUrl()}/track?o=${o.number}&k=${trackToken(o.id)}`,
      }),
    });
    return { ok: true, message: "Saved. The customer is being emailed the tracking number." };
  }
  return { ok: true, message: "Shipping details saved." };
}

const trackUrl = (o: { id: string; number: number }) => `${siteUrl()}/track?o=${o.number}&k=${trackToken(o.id)}`;

export async function togglePaid(id: string): Promise<OpState> {
  const actor = await requireStaff("orders");
  const o = await db.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
  if (o.isPaid && o.refundAmount > 0) return { error: "This order has a refund, so it stays marked as paid." };
  const { count } = await db.order.updateMany({ where: { id, isPaid: o.isPaid, refundAmount: 0 }, data: { isPaid: !o.isPaid, paidAt: o.isPaid ? null : new Date() } });
  if (!count) return { error: "This order just changed. Reload the page." };
  await audit(actor, o.isPaid ? "order.unpaid" : "order.paid", `BB-${o.number}`);
  revalidatePath("/admin", "layout");
  if (o.isPaid) return { ok: true, message: "Marked unpaid" };
  // One receipt per order, even if it is switched off and on again
  const first = await db.order.updateMany({ where: { id, receiptSentAt: null }, data: { receiptSentAt: new Date() } });
  if (!first.count) return { ok: true, message: "Marked as paid" };
  const { currency } = await getSettings();
  sendEmailLater({
    to: o.email,
    ...templates.receipt({
      name: o.name.split(" ")[0], number: o.number, total: formatPrice(o.total, currency), trackUrl: trackUrl(o),
      lines: [
        ...o.items.map((i) => `${i.quantity} x ${i.name}: ${formatPrice(i.price * i.quantity, currency)}`),
        ...(o.discount ? [`Discount: -${formatPrice(o.discount, currency)}`] : []),
        `Delivery: ${o.shipping ? formatPrice(o.shipping, currency) : "Free"}`,
      ],
    }),
  });
  return { ok: true, message: "Marked as paid. The customer is being emailed a receipt." };
}

/** Records money the store has already returned, and emails the customer. It doesn't move any money. */
export async function recordRefund(_: OpState, f: FormData): Promise<OpState> {
  const actor = await requireStaff("orders.refund");
  const o = await db.order.findUnique({ where: { id: s(f, "id", 40) } });
  if (!o) return { error: "Order not found." };
  if (!o.isPaid) return { error: "Mark the order as paid first." };
  const amount = Number(s(f, "amount", 12));
  const left = o.total - o.refundAmount;
  if (!Number.isInteger(amount) || amount < 1) return { error: "Enter a whole amount." };
  if (amount > left) return { error: `You can refund up to ${left}.` };
  // Only if nobody else recorded a refund in the meantime
  const { count } = await db.order.updateMany({ where: { id: o.id, isPaid: true, refundAmount: o.refundAmount }, data: { refundAmount: { increment: amount }, refundedAt: new Date() } });
  if (!count) return { error: "This order just changed. Reload the page." };
  await audit(actor, "order.refund", `BB-${o.number}`, String(amount));
  const { currency } = await getSettings();
  sendEmailLater({ to: o.email, ...templates.refund({ name: o.name.split(" ")[0], number: o.number, amount: formatPrice(amount, currency), trackUrl: trackUrl(o) }) });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Refund recorded. The customer is being emailed." };
}

const manualSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  phone: z.string().trim().transform(normalizePhone).refine((v) => PK_PHONE_RE.test(v), "Enter a valid Pakistani mobile number."),
  address: z.string().trim().min(1, "Address is required.").max(300),
  city: z.string().trim().min(1, "City is required.").max(60),
  notes: z.string().trim().max(500).default(""),
  discount: z.number().int().min(0).default(0),
  waiveShipping: z.boolean().default(false),
  items: z.array(z.object({ productId: z.string().min(1), size: z.string().max(20).default(""), color: z.string().max(40).default(""), quantity: z.number().int().min(1).max(50) })).min(1, "Add at least one product."),
});

/** Orders taken by phone/WhatsApp/Instagram (Aura's CreateOrderModal). Prices still come from the database. */
export async function createManualOrder(input: unknown): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const actor = await requireStaff("orders");
  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the order details." };
  const d = parsed.data;
  const products = await db.product.findMany({ where: { id: { in: d.items.map((i) => i.productId) } } });
  const items = d.items.map((it) => {
    const p = products.find((x) => x.id === it.productId);
    if (!p) throw new Error("Product not found");
    return { productId: p.id, name: p.name, image: productImages(p.images)[0] ?? "", size: it.size, color: it.color, price: p.price, costPrice: p.costPrice, quantity: it.quantity };
  });
  const settings = await getSettings();
  const subtotal = items.reduce((a, i) => a + i.price * i.quantity, 0);
  const discount = Math.min(d.discount, subtotal);
  const shipping = d.waiveShipping ? 0 : shippingFee(subtotal - discount, settings.shippingFee, settings.freeShippingOver);
  try {
    const order = await db.$transaction(async (tx) => {
      await lockOrders(tx);
      for (const it of items) {
        const res = await tx.product.updateMany({ where: { id: it.productId, stock: { gte: it.quantity } }, data: { stock: { decrement: it.quantity } } });
        if (res.count === 0) throw new Error(`STOCK:${it.name}`);
      }
      const customer = await tx.customer.upsert({ where: { email: d.email }, update: { name: d.name, phone: d.phone, city: d.city }, create: { name: d.name, email: d.email, phone: d.phone, city: d.city } });
      const last = await tx.order.findFirst({ orderBy: { number: "desc" }, select: { number: true } });
      return tx.order.create({
        data: {
          number: (last?.number ?? 1000) + 1, customerId: customer.id, name: d.name, email: d.email, phone: d.phone, address: d.address, city: d.city, notes: d.notes,
          subtotal, discount, shipping, total: subtotal - discount + shipping, costTotal: items.reduce((a, i) => a + i.costPrice * i.quantity, 0),
          status: "CONFIRMED", source: "MANUAL", items: { create: items },
        },
      });
    }, ORDER_TX);
    await audit(actor, "order.manual_create", `BB-${order.number}`, `${items.length} items`);
    sendEmailLater({ to: d.email, ...templates.orderPlaced({ name: d.name.split(" ")[0], number: order.number, total: formatPrice(order.total, settings.currency), trackUrl: trackUrl(order), confirmed: true }) });
    alertLowStock(items);
    revalidatePath("/admin", "layout");
    return { ok: true, id: order.id };
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.startsWith("STOCK:")) return { ok: false, message: `Not enough stock for ${msg.slice(6)}.` };
    return { ok: false, message: "Could not create the order." };
  }
}

export async function goToOrder(id: string) {
  await requireStaff("orders");
  redirect(`/admin/orders/${id}`);
}
