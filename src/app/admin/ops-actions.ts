"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assignableRoles, can, canManage, discountAllowed, EMPLOYEE_MAX, isStaffRole } from "@/lib/permissions";
import { generateToken, staffPasswordError, staffResetHash } from "@/lib/security";
import { DEFAULT_STOREFRONT, getSettings, getStorefront, type Storefront } from "@/lib/settings";
import { homeText, TEXT_LINES } from "@/lib/home-text";
import { cleanPages } from "@/lib/pages";
import { shippingFee } from "@/lib/pricing";
import { emailTime, sendEmail, sendEmailLater, siteUrl, templates } from "@/lib/email";
import { alertLowStock } from "@/lib/notify";
import { trackToken } from "@/lib/order-access";
import { recomputeRating } from "@/lib/ratings";
import { lockOrders, ORDER_TX } from "@/lib/order-lock";
import { formatPrice, isLocalPath, isWebUrl, productImages } from "@/lib/utils";
import { cut, firstName, isImageUrl, readDate, sizeList, tidy, whatsappNumber, wholeNumber } from "@/lib/input";
import { emailSchema, line, personName, phoneSchema, requiredLine, text } from "@/lib/validation";

export type OpState = { ok?: boolean; error?: string; message?: string } | null;
const s = (f: FormData, k: string, max = 300) => cut(tidy(f.get(k)).trim(), max);
const n = (f: FormData, k: string) => wholeNumber(s(f, k)) ?? 0;

/* ================= Coupons ================= */

const tooBig = `Employees can make codes up to ${EMPLOYEE_MAX.percent}% off or Rs. ${EMPLOYEE_MAX.amount.toLocaleString()} off. Ask an admin for bigger ones.`;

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
  for (const [key, label] of [["minOrder", "minimum order"], ["maxDiscount", "maximum discount"], ["perCustomerLimit", "limit per customer"], ["usageLimit", "usage limit"]]) {
    // A limit that can't be read must not quietly become "no limit"
    if (s(f, key) && wholeNumber(s(f, key)) === null) return { error: `Enter a valid ${label}.` };
  }
  const startsAt = readDate(s(f, "startsAt"));
  const endsAt = readDate(s(f, "endsAt"));
  if (startsAt === undefined || endsAt === undefined) return { error: "Enter valid start and end dates." };
  const old = id ? await db.coupon.findUnique({ where: { id }, select: { type: true, value: true } }) : null;
  if (id && !old) return { error: "That code no longer exists." };
  if ((old && !discountAllowed(actor.role, old)) || !discountAllowed(actor.role, { type, value })) return { error: tooBig };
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

export async function toggleCoupon(id: string): Promise<OpState> {
  const actor = await requireStaff("coupons");
  const c = await db.coupon.findUniqueOrThrow({ where: { id } });
  if (!discountAllowed(actor.role, c)) return { error: tooBig };
  await db.coupon.update({ where: { id }, data: { isActive: !c.isActive } });
  await audit(actor, "coupon.toggle", c.code, String(!c.isActive));
  revalidatePath("/admin/coupons");
  return { ok: true };
}

export async function deleteCoupon(id: string): Promise<OpState> {
  const actor = await requireStaff("coupons");
  const found = await db.coupon.findUniqueOrThrow({ where: { id } });
  if (!discountAllowed(actor.role, found)) return { error: tooBig };
  const c = await db.coupon.delete({ where: { id } });
  await audit(actor, "coupon.delete", c.code);
  revalidatePath("/admin/coupons");
  return { ok: true };
}

/* ================= Storefront (homepage & essentials) ================= */

const safeHref = (v: string) => (isLocalPath(v) ? v : "/shop");
const safeImg = (v: string) => (isImageUrl(v) ? v : "");

/** The help page and policy pages. Everything is cleaned and size-limited by cleanPages. */
export async function savePages(_: OpState, f: FormData): Promise<OpState> {
  const actor = await requireStaff("storefront");
  const raw = tidy(f.get("pages"));
  if (!raw || raw.length > 200_000) return { error: "Those pages are too long to save." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Something went wrong. Reload the page and try again." };
  }
  const pages = cleanPages(parsed);
  await db.setting.upsert({ where: { key: "pages" }, update: { value: JSON.stringify(pages) }, create: { key: "pages", value: JSON.stringify(pages) } });
  await audit(actor, "pages.update");
  revalidatePath("/", "layout");
  return { ok: true, message: "Pages updated." };
}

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

  // The deal sets a price, so employees can't change it: theirs is replaced by the one saved now
  const keepDeal = !can(actor.role, "storefront.deal");
  const saved = keepDeal ? (await getStorefront()).deal : null;
  const dealProductId = saved ? saved.productId : s(f, "deal_productId", 40);
  const dealPrice = saved ? saved.price : n(f, "deal_price");
  const dealActive = saved ? saved.active : f.get("deal_active") === "on";
  if (dealActive && !saved) {
    const p = await db.product.findUnique({ where: { id: dealProductId } });
    if (!p) return { error: "Choose a product for the deal." };
    if (dealPrice <= 0 || dealPrice >= p.price) return { error: `Deal price must be below the normal price (${p.price}).` };
  }
  const dealEnd = saved ? (saved.endsAt ? new Date(saved.endsAt) : null) : readDate(s(f, "deal_endsAt"));
  if (dealEnd === undefined) return { error: "Enter a valid end date for the deal." };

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
    deal: { active: dealActive, productId: dealProductId, price: dealPrice, endsAt: dealEnd?.toISOString() ?? "", title: saved ? saved.title : s(f, "deal_title", 60) },
    trust: [0, 1, 2, 3].map((i) => s(f, `trust${i}`, 60)).filter(Boolean),
    whatsapp: { show: f.get("wa_show") === "on", number: whatsappNumber(f.get("wa_number")), message: s(f, "wa_message", 200) },
    sizeRun: { show: f.get("sizeRun_show") === "on", satin: f.get("sizeRun_satin") === "on", bras: sizeList(f.get("sizeRun_bras")), letters: sizeList(f.get("sizeRun_letters")) },
    dealButton: s(f, "dealButton", 30),
    text: homeText(Object.fromEntries(TEXT_LINES.map(([key, l]) => {
      const v = s(f, `text_${key}`, l.max);
      return [key, l.link && v && !isLocalPath(v) && !(l.web && isWebUrl(v)) ? l.text : v];
    }))),
  };
  await db.setting.upsert({ where: { key: "storefront" }, update: { value: JSON.stringify(sf) }, create: { key: "storefront", value: JSON.stringify(sf) } });
  await audit(actor, "storefront.update");
  revalidatePath("/", "layout");
  return { ok: true, message: "Homepage updated." };
}

/* ================= Reviews ================= */

export async function moderateReview(id: string, show: boolean) {
  const approved = show === true;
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
  if (!(await sendEmail({ to: m.email, ...templates.supportReply({ name: firstName(m.name), subject: m.subject, reply, original: m.message }) }))) {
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
  const email = emailSchema.safeParse(f.get("email")).data;
  const role = s(f, "role");
  const password = s(f, "password", 200);
  if (!name) return { error: "Name is required." };
  if (!email) return { error: "Enter a valid email." };
  if (!(assignableRoles(actor.role) as string[]).includes(role)) return { error: "You can't create that role." };
  if (role === "SUPERADMIN") return inviteOwner(actor, name, email, s(f, "partnerId", 40));
  const err = staffPasswordError(password);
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
  // Team members only: a customer's account must never become a staff account
  if (!target || !isStaffRole(target.role)) return { error: "User not found." };
  if (!canManage(actor, target)) return { error: "You don't have permission to change this account." };
  const role = s(f, "role");
  // Owners are only ever added by invite, never by promoting an existing account
  if (role && (role === "SUPERADMIN" || !(assignableRoles(actor.role) as string[]).includes(role))) return { error: "You can't assign that role." };
  const password = s(f, "password", 200);
  if (password) {
    const err = staffPasswordError(password);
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

/**
 * A new owner is invited by email and picks their own password from the link, so nobody else ever knows it.
 * Until they accept, the person who invited them can cancel. After that, the account is theirs alone.
 */
async function inviteOwner(actor: { id: string; name: string; role: string }, name: string, email: string, partnerId: string): Promise<OpState> {
  if (await db.user.findUnique({ where: { email } })) return { error: "That email is already registered." };
  if (partnerId) {
    const partner = await db.partner.findUnique({ where: { id: partnerId }, select: { userId: true, leftAt: true } });
    if (!partner || partner.leftAt) return { error: "Choose a current partner, or none." };
    if (partner.userId) return { error: "That partner is already linked to a login." };
  }
  const token = generateToken();
  const user = await db.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        name, email, role: "SUPERADMIN", isVerified: true, createdById: actor.id, invitedAt: new Date(),
        // Nobody knows this password: the owner sets their own from the invite link
        password: await bcrypt.hash(generateToken(), 12),
        resetHash: staffResetHash(token), resetExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60_000),
      },
    });
    if (partnerId) await tx.partner.updateMany({ where: { id: partnerId, userId: null }, data: { userId: u.id } });
    return u;
  });
  const sent = await sendEmail({ to: email, ...templates.ownerInvite(`${siteUrl()}/admin/login/reset?token=${token}`, actor.name) });
  await audit(actor, "team.invite_owner", email);
  revalidatePath("/admin/team");
  revalidatePath("/admin/partners");
  if (!sent) return { ok: true, message: `${user.name} was added, but the invite email didn't send. Cancel the invite and try again.` };
  return { ok: true, message: `Invite sent to ${email}. The link works for 7 days.` };
}

/** Only the owner who sent an invite can take it back, and only before it's accepted. */
export async function cancelInvite(id: string): Promise<OpState> {
  const actor = await requireStaff("team");
  if (actor.role !== "SUPERADMIN") return { error: "You don't have permission to do that." };
  const target = await db.user.findUnique({ where: { id }, select: { id: true, email: true, invitedAt: true, createdById: true, role: true } });
  if (!target || target.role !== "SUPERADMIN" || !target.invitedAt) return { error: "That invite was already accepted or cancelled." };
  if (target.createdById !== actor.id) return { error: "Only the owner who sent this invite can cancel it." };
  // Checked again in the delete, so an invite accepted a moment ago is never removed
  const removed = await db.$transaction(async (tx) => {
    const res = await tx.user.deleteMany({ where: { id, invitedAt: { not: null } } });
    if (res.count) await tx.partner.updateMany({ where: { userId: id }, data: { userId: null } });
    return res.count;
  });
  if (!removed) return { error: "That invite was just accepted, so it can't be cancelled." };
  await audit(actor, "team.cancel_invite", target.email);
  revalidatePath("/admin/team");
  revalidatePath("/admin/partners");
  return { ok: true, message: "Invite cancelled." };
}

/**
 * Emergency freeze: if an owner's account may have been broken into, another owner can lock it at once.
 * It signs them out everywhere and blocks sign-in. Only the real owner can unlock it, with Forgot password,
 * because that needs their own email inbox. Both owners are emailed straight away.
 */
export async function freezeOwner(id: string): Promise<OpState> {
  const actor = await requireStaff("team");
  if (actor.role !== "SUPERADMIN") return { error: "You don't have permission to do that." };
  if (id === actor.id) return { error: "You can't freeze your own account." };
  const target = await db.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, invitedAt: true, frozenAt: true, isActive: true } });
  if (!target || target.role !== "SUPERADMIN" || target.invitedAt) return { error: "Only an owner who has accepted their invite can be frozen." };
  if (target.frozenAt) return { error: `${target.name} is already frozen.` };
  await db.$transaction([
    db.user.update({ where: { id }, data: { frozenAt: new Date(), frozenById: actor.id, tokenVersion: { increment: 1 } } }),
    db.session.deleteMany({ where: { userId: id } }),
    db.adminCode.deleteMany({ where: { userId: id } }),
  ]);
  const when = emailTime();
  sendEmailLater({ to: target.email, ...templates.ownerFrozen({ who: target.name, by: actor.name, when, self: true, url: `${siteUrl()}/admin/login/forgot` }) });
  const others = await db.user.findMany({ where: { role: "SUPERADMIN", isActive: true, invitedAt: null, id: { not: id } }, select: { email: true }, take: 5 });
  for (const o of others) sendEmailLater({ to: o.email, ...templates.ownerFrozen({ who: target.name, by: actor.name, when, self: false, url: `${siteUrl()}/admin/team` }) });
  await audit(actor, "team.freeze", target.email);
  revalidatePath("/admin/team");
  return { ok: true, message: `${target.name} is frozen and signed out everywhere. They can unlock it with Forgot password.` };
}

export async function setUserActive(id: string, on: boolean): Promise<OpState> {
  const active = on === true;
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
  if (courierUrl && !/^https:\/\/[^\s"'<>\\]+$/.test(courierUrl)) return { error: "Courier link must start with https:// and have no spaces." };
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
        name: firstName(o.name), number: o.number, courier: o.courierName, tracking: o.trackingNumber, courierUrl: o.courierUrl,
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
      name: firstName(o.name), number: o.number, total: formatPrice(o.total, currency), trackUrl: trackUrl(o),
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
  sendEmailLater({ to: o.email, ...templates.refund({ name: firstName(o.name), number: o.number, amount: formatPrice(amount, currency), trackUrl: trackUrl(o) }) });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Refund recorded. The customer is being emailed." };
}

const manualSchema = z.object({
  name: personName("Customer name", 80),
  email: emailSchema,
  phone: phoneSchema,
  address: requiredLine("Address", 300),
  city: requiredLine("City", 60),
  notes: text(500).default(""),
  discount: z.number().int().min(0).max(10_000_000).default(0),
  waiveShipping: z.boolean().default(false),
  items: z
    .array(z.object({ productId: z.string().min(1).max(40), size: line(20).default(""), color: line(40).default(""), quantity: z.number().int().min(1).max(50) }))
    .min(1, "Add at least one product.")
    .max(50, "Too many different items in one order."),
});

/** Orders taken by phone/WhatsApp/Instagram (Aura's CreateOrderModal). Prices still come from the database. */
export async function createManualOrder(input: unknown): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const actor = await requireStaff("orders");
  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the order details." };
  const d = parsed.data;
  const products = await db.product.findMany({ where: { id: { in: d.items.map((i) => i.productId) } } });
  if (d.items.some((it) => !products.some((p) => p.id === it.productId))) return { ok: false, message: "One of these products no longer exists. Remove it and try again." };
  const items = d.items.map((it) => {
    const p = products.find((x) => x.id === it.productId)!;
    return { productId: p.id, name: p.name, image: productImages(p.images)[0] ?? "", size: it.size, color: it.color, price: p.price, costPrice: p.costPrice, quantity: it.quantity };
  });
  const settings = await getSettings();
  const subtotal = items.reduce((a, i) => a + i.price * i.quantity, 0);
  const discount = Math.min(d.discount, subtotal);
  if (!can(actor.role, "orders.refund") && discount > Math.floor((subtotal * EMPLOYEE_MAX.percent) / 100)) {
    return { ok: false, message: `Employees can take up to ${EMPLOYEE_MAX.percent}% off an order. Ask an admin for a bigger discount.` };
  }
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
    await audit(actor, "order.manual_create", `BB-${order.number}`, [`${items.length} items`, discount && `discount ${discount}`, d.waiveShipping && "free delivery"].filter(Boolean).join(", "));
    sendEmailLater({ to: d.email, ...templates.orderPlaced({ name: firstName(d.name), number: order.number, total: formatPrice(order.total, settings.currency), trackUrl: trackUrl(order), confirmed: true }) });
    alertLowStock(items);
    revalidatePath("/admin", "layout");
    return { ok: true, id: order.id };
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.startsWith("STOCK:")) return { ok: false, message: `Not enough stock for ${msg.slice(6)}.` };
    console.error("[manual-order]", e);
    return { ok: false, message: "Could not create the order." };
  }
}
