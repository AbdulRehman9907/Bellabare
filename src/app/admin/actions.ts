"use server";

import { BAG_REMINDERS_KEY, ORDER_ALERT_KEY, REVIEW_REQUESTS_KEY } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/lib/db";
import { createSession, destroySession, knownDevice, rememberDevice, requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { can, isStaffRole } from "@/lib/permissions";
import { limit, limitAccount, limitShared } from "@/lib/rate-limit";
import { generateOtp, generateToken, safeEqualHex, sha256, staffPasswordError, staffResetHash } from "@/lib/security";
import { emailSchema } from "@/lib/validation";
import { saveImage } from "@/lib/uploads";
import { cancelWhy, formatPrice, isCancelReason, isLocalPath, ORDER_STATUSES, slugify } from "@/lib/utils";
import { emailTime, sendEmail, sendEmailLater, siteUrl, templates } from "@/lib/email";
import { checkAdminCode, deviceName, emailCodeOn, resendAdminCode, startAdminCode } from "@/lib/admin-code";
import { cut, firstName, isImageUrl, noLinks, oneLine, removeLinks, tidy, wholeNumber } from "@/lib/input";
import { lockOrders, ORDER_TX } from "@/lib/order-lock";
import { trackToken } from "@/lib/order-access";

export type FormState = { ok?: boolean; error?: string; message?: string } | null;

const str = (f: FormData, k: string, max = 4000) => cut(tidy(f.get(k)).trim(), max);

/** True when a number box holds something that isn't a whole number from 0 to `max`. Empty is fine. */
const badNumber = (f: FormData, k: string, max?: number) => str(f, k) !== "" && wholeNumber(str(f, k), max) === null;

/** Names in other alphabets leave nothing to build a web address from. */
const makeSlug = (v: string, word: string) => slugify(v).replace(/^-+|-+$/g, "").slice(0, 80) || `${word}-${Math.random().toString(36).slice(2, 8)}`;

/* ---------------- Auth ---------------- */

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

export async function login(_: FormState, f: FormData): Promise<FormState> {
  const email = str(f, "email", 160).toLowerCase();
  const limited = (await limit("login")) || (await limit("login", `admin:${email}`));
  if (limited) return { error: limited };
  const user = await db.user.findUnique({ where: { email } });
  const busy = await limitAccount(`admin:${email}`, await knownDevice("admin", user));
  if (busy) return { error: busy };
  // Always compare, so response time doesn't reveal which emails are staff
  const ok = await bcrypt.compare(str(f, "password").slice(0, 128), user?.password ?? DUMMY_HASH);
  if (!user || !ok || !isStaffRole(user.role)) return { error: "Incorrect email or password." };
  if (!user.isActive) return { error: "This account has been deactivated." };
  if (user.frozenAt) return { error: FROZEN };
  const next = adminNext(str(f, "next"));
  // A browser that hasn't signed in before also needs a code from the staff member's inbox
  if (emailCodeOn() && !(await knownDevice("admin", user))) {
    const problem = await startAdminCode(user);
    if (problem) return { error: problem };
    await audit(user, "auth.code_sent");
    redirect(`/admin/login/code${next === "/admin" ? "" : `?next=${encodeURIComponent(next)}`}`);
  }
  await signIn(user);
  redirect(next);
}

const FROZEN = "This account was frozen for safety. Use Forgot password to unlock it.";

const adminNext = (next: string) => (isLocalPath(next) && /^\/admin(?![^/?])/.test(next) ? next : "/admin");

async function signIn(user: { id: string; name: string; role: string; tokenVersion: number }) {
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession("admin", user);
  await audit(user, "auth.login");
}

export async function verifyAdminCode(_: FormState, f: FormData): Promise<FormState> {
  const limited = await limit("verify", "admin-code");
  if (limited) return { error: limited };
  const res = await checkAdminCode(str(f, "code", 20).replace(/\s/g, ""));
  if ("error" in res) return { error: res.error };
  const user = await db.user.findUnique({ where: { id: res.userId } });
  if (!user || !user.isActive || !isStaffRole(user.role)) return { error: "This account can't sign in. Contact the store owner." };
  if (user.frozenAt) return { error: FROZEN };
  await signIn(user);
  // Tell them, and the owner when it's someone else, that a new device is now signed in
  const device = await deviceName();
  const when = emailTime();
  sendEmailLater({ to: user.email, ...templates.staffNewDevice({ who: user.name, device, when, self: true, url: `${siteUrl()}/admin/settings` }) });
  if (user.role !== "SUPERADMIN") {
    const owners = await db.user.findMany({ where: { role: "SUPERADMIN", isActive: true }, select: { email: true }, take: 5 });
    for (const o of owners) sendEmailLater({ to: o.email, ...templates.staffNewDevice({ who: user.name, device, when, self: false, url: `${siteUrl()}/admin/team` }) });
  }
  redirect(adminNext(str(f, "next")));
}

export async function resendCode(): Promise<FormState> {
  const limited = await limit("otp", "admin-code");
  if (limited) return { error: limited };
  const problem = await resendAdminCode();
  return problem ? { error: problem } : { ok: true, message: "A new code is on its way." };
}

export async function logout() {
  await destroySession("admin");
  redirect("/admin/login");
}


export async function forgotAdminPassword(_: FormState, f: FormData): Promise<FormState> {
  const limited = await limit("reset", "admin");
  if (limited) return { error: limited };
  const email = emailSchema.safeParse(f.get("email"));
  if (!email.success) return { error: "Enter a valid email address." };
  const generic = { ok: true, message: "If that's a staff email, a reset link is on its way. It works for 30 minutes." };
  // All the work happens after the reply, so timing doesn't reveal which emails are staff
  after(async () => {
    try {
      const user = await db.user.findUnique({ where: { email: email.data } });
      if (!user || !user.isActive || !isStaffRole(user.role)) return;
      // One link every 2 minutes per account, however many computers ask
      if (user.resetExpiresAt && user.resetExpiresAt.getTime() - Date.now() > 28 * 60_000) return;
      const key = `admin-reset:${user.email}`;
      if ((await limitShared("codeMail", key)) || (await limitShared("codeMailDay", key))) return;
      const token = generateToken();
      await db.user.update({ where: { id: user.id }, data: { resetHash: staffResetHash(token), resetExpiresAt: new Date(Date.now() + 30 * 60_000) } });
      await audit(user, "auth.reset_request");
      await sendEmail({ to: user.email, ...templates.staffReset(`${siteUrl()}/admin/login/reset?token=${token}`) });
    } catch (e) {
      console.error("[admin-reset]", (e as Error).message);
    }
  });
  return generic;
}

export async function resetAdminPassword(_: FormState, f: FormData): Promise<FormState> {
  const limited = await limit("verify", "admin-reset");
  if (limited) return { error: limited };
  const password = str(f, "password");
  const problem = staffPasswordError(password);
  if (problem) return { error: problem };
  const invalid = { error: "This link is invalid or has expired. Ask for a new one." };
  const token = str(f, "token");
  if (!/^[a-f0-9]{64}$/.test(token)) return invalid;
  const where = { resetHash: staffResetHash(token), resetExpiresAt: { gt: new Date() }, isActive: true };
  const user = await db.user.findFirst({ where });
  if (!user || !isStaffRole(user.role)) return invalid;
  // The link is checked again in the update, so it can only be used once
  const { count } = await db.user.updateMany({
    where: { id: user.id, ...where },
    // Choosing a password also accepts an owner invite and unlocks a frozen account: both need this inbox
    data: { password: await bcrypt.hash(password, 12), resetHash: null, resetExpiresAt: null, tokenVersion: { increment: 1 }, invitedAt: null, frozenAt: null, frozenById: null },
  });
  if (!count) return invalid;
  if (user.frozenAt) {
    const owners = await db.user.findMany({ where: { role: "SUPERADMIN", isActive: true, invitedAt: null }, select: { email: true }, take: 5 });
    const mail = templates.ownerUnfrozen({ who: user.name, when: emailTime() });
    for (const o of owners) sendEmailLater({ to: o.email, ...mail });
  }
  if (user.invitedAt) await audit(user, "auth.invite_accepted");
  await rememberDevice("admin", { id: user.id, tokenVersion: user.tokenVersion + 1 });
  await audit(user, "auth.password_reset");
  sendEmailLater({ to: user.email, ...templates.staffPasswordChanged() });
  return { ok: true, message: "Password changed. You can sign in now." };
}

/* ---------------- Uploads ---------------- */

export async function uploadImages(f: FormData): Promise<{ urls: string[]; error?: string }> {
  await requireStaff("products");
  const limited = await limit("upload");
  if (limited) return { urls: [], error: limited };
  const files = f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0).slice(0, 10);
  const urls: string[] = [];
  for (const file of files) {
    const res = await saveImage(file);
    if (res.error) return { urls, error: res.error };
    urls.push(res.url!);
  }
  return { urls };
}

/* ---------------- Products ---------------- */

export async function saveProduct(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff("products");
  const id = str(f, "id", 40);
  const name = str(f, "name", 120).replace(/\s+/g, " ");
  const price = wholeNumber(str(f, "price"));
  const categoryId = str(f, "categoryId", 40);
  if (!name) return { error: "Name is required." };
  if (!price) return { error: "Enter a price of at least 1." };
  if (badNumber(f, "compareAt")) return { error: "Enter a valid compare-at price." };
  if (badNumber(f, "stock", 1_000_000)) return { error: "Enter a valid stock number." };
  if (badNumber(f, "costPrice")) return { error: "Enter a valid cost price." };
  if (!(await db.category.findUnique({ where: { id: categoryId }, select: { id: true } }))) return { error: "Choose a category." };
  const existing = id ? await db.product.findUnique({ where: { id }, select: { price: true, compareAt: true } }) : null;
  if (id && !existing) return { error: "That product no longer exists." };

  const compareAt = wholeNumber(str(f, "compareAt"));
  // Employees can add products, but only an admin can change the price of one that's already for sale
  if (existing && !can(actor.role, "products.price") && (price !== existing.price || (compareAt && compareAt > price ? compareAt : null) !== existing.compareAt)) {
    return { error: "Only an admin can change prices. Put the old price back, or ask an admin." };
  }
  let slug = makeSlug(str(f, "slug", 120) || name, "item");
  if (await db.product.findFirst({ where: { slug, NOT: id ? { id } : undefined } })) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;

  let images: string[] = [];
  let colors: { name: string; hex: string }[] = [];
  try {
    images = (JSON.parse(str(f, "images", 20_000) || "[]") as string[]).filter((u) => isImageUrl(u) && u.length <= 500).slice(0, 12);
    colors = (JSON.parse(str(f, "colors", 20_000) || "[]") as { name: string; hex: string }[])
      .map((c) => ({ name: cut(oneLine(c?.name), 40).trim(), hex: String(c?.hex) }))
      .filter((c) => c.name && /^#[0-9a-fA-F]{6}$/.test(c.hex))
      .slice(0, 30);
  } catch {
    return { error: "Invalid image or colour data." };
  }

  const data = {
    name,
    slug,
    description: str(f, "description"),
    details: str(f, "details"),
    price,
    compareAt: compareAt && compareAt > price ? compareAt : null,
    sku: str(f, "sku", 40),
    stock: wholeNumber(str(f, "stock")) ?? 0,
    sizes: str(f, "sizes").split(",").map((s) => cut(oneLine(s), 20).trim()).filter(Boolean).slice(0, 30).join(","),
    colors: JSON.stringify(colors),
    images: JSON.stringify(images),
    featured: f.get("featured") === "on",
    active: f.get("active") === "on",
    categoryId,
  };

  // Cost price is finance data: only super admins may set it; others leave it untouched
  const cost = can(actor.role, "finance.view") && f.get("costPrice") !== null ? { costPrice: wholeNumber(str(f, "costPrice")) ?? 0 } : {};
  if (id) await db.product.update({ where: { id }, data: { ...data, ...cost } });
  else await db.product.create({ data: { ...data, ...cost } });
  await audit(actor, id ? "product.update" : "product.create", name);
  revalidatePath("/", "layout");
  redirect("/admin/products?saved=1");
}

export async function deleteProduct(id: string) {
  const actor = await requireStaff("products.delete");
  const p = await db.product.delete({ where: { id } });
  await audit(actor, "product.delete", p.name);
  revalidatePath("/", "layout");
}

export async function toggleProduct(id: string, field: "active" | "featured") {
  if (field !== "active" && field !== "featured") return;
  const actor = await requireStaff("products");
  const p = await db.product.findUniqueOrThrow({ where: { id } });
  await db.product.update({ where: { id }, data: { [field]: !p[field] } });
  await audit(actor, `product.${field}`, p.name, String(!p[field]));
  revalidatePath("/", "layout");
}

export async function adjustStock(id: string, stock: number): Promise<FormState> {
  const actor = await requireStaff("products");
  const amount = wholeNumber(stock, 1_000_000);
  if (amount === null) return { error: "Enter a valid stock number." };
  const p = await db.product.update({ where: { id }, data: { stock: amount } });
  await audit(actor, "product.stock", p.name, String(p.stock));
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ---------------- Categories ---------------- */

export async function saveCategory(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff("categories");
  const id = str(f, "id", 40);
  const name = str(f, "name", 80).replace(/\s+/g, " ");
  if (!name) return { error: "Name is required." };
  if (id && !(await db.category.findUnique({ where: { id }, select: { id: true } }))) return { error: "That category no longer exists." };
  const slug = makeSlug(str(f, "slug", 80) || name, "category");
  if (await db.category.findFirst({ where: { slug, NOT: id ? { id } : undefined } })) return { error: "Another category already uses that slug." };
  const image = str(f, "image", 500);
  if (image && !isImageUrl(image)) return { error: "That image can't be used. Upload it again." };
  const data = {
    name,
    slug,
    description: str(f, "description", 300),
    image,
    isActive: f.get("isActive") === "on",
    showInMenu: f.get("showInMenu") === "on",
  };
  if (id) await db.category.update({ where: { id }, data });
  else await db.category.create({ data: { ...data, sortOrder: await db.category.count() } });
  await audit(actor, id ? "category.update" : "category.create", name);
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Category updated." : "Category created." };
}

/** Moves a category one place up or down; rewrites sortOrder as 0..n so ties can't stall it. */
export async function moveCategory(id: string, dir: "up" | "down"): Promise<FormState> {
  const actor = await requireStaff("categories");
  const all = await db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, name: true } });
  const i = all.findIndex((c) => c.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= all.length) return { ok: true };
  [all[i], all[j]] = [all[j], all[i]];
  await db.$transaction(all.map((c, n) => db.category.update({ where: { id: c.id }, data: { sortOrder: n } })));
  await audit(actor, "category.reorder", all[j].name);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Flips one of the category's visibility switches straight from the list. */
export async function toggleCategory(id: string, field: "isActive" | "showInMenu"): Promise<FormState> {
  if (field !== "isActive" && field !== "showInMenu") return { error: "Unknown setting." };
  const actor = await requireStaff("categories");
  const c = await db.category.findUnique({ where: { id }, select: { isActive: true, showInMenu: true } });
  if (!c) return { error: "That category no longer exists." };
  const updated = await db.category.update({ where: { id }, data: { [field]: !c[field] } });
  await audit(actor, `category.${field === "isActive" ? (updated.isActive ? "show" : "hide") : updated.showInMenu ? "menu.add" : "menu.remove"}`, updated.name);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteCategory(id: string): Promise<FormState> {
  const actor = await requireStaff("categories");
  const count = await db.product.count({ where: { categoryId: id } });
  if (count > 0) return { error: `It still has ${count} ${count === 1 ? "product" : "products"}. To stop selling them, switch off "Visible in store" instead. To delete it, first move or delete its products.` };
  const c = await db.category.delete({ where: { id } });
  await audit(actor, "category.delete", c.name);
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ---------------- Orders ---------------- */

export async function updateOrderStatus(id: string, status: string, cancel?: { reason: string; note?: string }): Promise<{ error?: string }> {
  const actor = await requireStaff("orders");
  if (!ORDER_STATUSES.includes(status as (typeof ORDER_STATUSES)[number])) return { error: "Unknown status." };
  // The customer is told why, so a cancel always needs a reason
  const reason = status === "CANCELLED" ? cancel?.reason ?? "" : "";
  const note = status === "CANCELLED" ? removeLinks(cut(oneLine(cancel?.note), 300)) : "";
  if (status === "CANCELLED" && !isCancelReason(reason)) return { error: "Choose why the order is cancelled." };
  if (reason === "OTHER" && !note) return { error: "Write a short note saying why." };
  const order = await db.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) return { error: "That order no longer exists." };
  if (order.status === status) return {};

  try {
    await db.$transaction(async (tx) => {
      await lockOrders(tx);
      // Only from the status just read, so two clicks at the same moment can't return the stock twice
      const { count } = await tx.order.updateMany({
        where: { id, status: order.status },
        data: {
          status,
          deliveredAt: status === "DELIVERED" ? new Date() : null,
          cancelReason: reason,
          cancelNote: note,
          ...(status === "DELIVERED" && !order.isPaid ? { isPaid: true, paidAt: new Date(), receiptSentAt: order.receiptSentAt ?? new Date() } : {}),
        },
      });
      if (!count) throw new Error("CHANGED");
      // Return stock when cancelling, take it again when un-cancelling
      const restock = status === "CANCELLED";
      if (!restock && order.status !== "CANCELLED") return;
      for (const it of order.items) {
        if (!it.productId) continue;
        const where = restock ? { id: it.productId } : { id: it.productId, stock: { gte: it.quantity } };
        const taken = await tx.product.updateMany({ where, data: { stock: restock ? { increment: it.quantity } : { decrement: it.quantity } } });
        if (!restock && !taken.count) throw new Error(`STOCK:${it.name}`);
      }
      if (order.couponCode) {
        await tx.coupon.updateMany({ where: restock ? { code: order.couponCode, usedCount: { gt: 0 } } : { code: order.couponCode }, data: { usedCount: restock ? { decrement: 1 } : { increment: 1 } } });
      }
    }, ORDER_TX);
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === "CHANGED") return { error: "This order just changed. Reload the page." };
    if (msg.startsWith("STOCK:")) return { error: `Not enough stock to reopen this order: ${msg.slice(6)}.` };
    throw e;
  }
  await audit(actor, "order.status", `BB-${order.number}`, `${order.status} → ${status}${reason ? ` (${reason}${note ? `: ${note}` : ""})` : ""}`);
  if (["CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"].includes(status)) {
    const settings = await getSettings();
    const money = (n: number) => formatPrice(n, settings.currency);
    // Cash is collected on delivery, so the delivered email doubles as the receipt
    const paid = status === "DELIVERED" && !order.isPaid && !order.receiptSentAt ? money(order.total) : undefined;
    sendEmailLater({
      to: order.email,
      ...templates.orderStatus({
        name: firstName(order.name), number: order.number, status, paid, courier: order.courierName, tracking: order.trackingNumber, courierUrl: order.courierUrl,
        total: money(order.total), alreadyPaid: order.isPaid ? money(order.total - order.refundAmount) : undefined,
        why: cancelWhy(reason, noLinks(note)), shopUrl: siteUrl(), contactPhone: settings.contactPhone,
        trackUrl: `${siteUrl()}/track?o=${order.number}&k=${trackToken(order.id)}`,
      }),
    });
  }
  revalidatePath("/admin", "layout");
  return {};
}

export async function deleteOrder(id: string) {
  const actor = await requireStaff("orders.delete");
  const o = await db.order.delete({ where: { id } });
  await audit(actor, "order.delete", `BB-${o.number}`);
  revalidatePath("/admin", "layout");
  redirect("/admin/orders");
}

/* ---------------- Settings ---------------- */

export async function saveSettings(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff("settings");
  const keys = ["storeName", "currency", "shippingFee", "freeShippingOver", "contactEmail", "contactPhone", "lowStockThreshold", "businessAddress", "returnDays", "deliveryTime"];
  const alert = str(f, ORDER_ALERT_KEY, 200).toLowerCase();
  if (alert && !emailSchema.safeParse(alert).success) return { error: "Enter a valid email for new order alerts." };
  if (str(f, "contactEmail") && !emailSchema.safeParse(str(f, "contactEmail")).success) return { error: "Enter a valid contact email." };
  for (const [key, label] of [["storeName", "store name"], ["currency", "currency symbol"]]) {
    if (f.get(key) !== null && !str(f, key)) return { error: `Enter the ${label}.` };
  }
  // A wrong number here changes what every customer pays
  for (const [key, label, max] of [["shippingFee", "delivery fee", 100_000], ["freeShippingOver", "free delivery amount", 10_000_000], ["lowStockThreshold", "low stock number", 100_000], ["returnDays", "number of return days", 365]] as const) {
    if (badNumber(f, key, max)) return { error: `Enter a valid ${label}.` };
  }
  if (f.get(ORDER_ALERT_KEY) !== null) {
    await db.setting.upsert({ where: { key: ORDER_ALERT_KEY }, update: { value: alert }, create: { key: ORDER_ALERT_KEY, value: alert } });
  }
  if (f.get("emailToggles") !== null) {
    for (const key of [REVIEW_REQUESTS_KEY, BAG_REMINDERS_KEY]) {
      const value = f.get(key) === "on" ? "on" : "off";
      await db.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
    }
  }
  for (const key of keys) {
    if (f.get(key) === null) continue;
    const value = str(f, key, 300).replace(/\s+/g, " ");
    await db.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
  }
  await audit(actor, "settings.update");
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved." };
}

export async function changePassword(_: FormState, f: FormData): Promise<FormState> {
  const actor = await requireStaff();
  const current = str(f, "current");
  const next = str(f, "next");
  const err = staffPasswordError(next);
  if (err) return { error: err };
  const limited = (await limit("login", `pw:${actor.id}`)) ?? (await limitShared("device", `pw:${actor.id}`));
  if (limited) return { error: limited };
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!(await bcrypt.compare(current.slice(0, 128), user.password))) return { error: "Current password is incorrect." };
  const updated = await db.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(next, 12), resetHash: null, resetExpiresAt: null, tokenVersion: { increment: 1 } } });
  await createSession("admin", updated);
  await audit(actor, "auth.password_change");
  return { ok: true, message: "Password updated. Other sessions were signed out." };
}

export type EmailState = { ok?: boolean; error?: string; message?: string; pending?: string } | null;

// The code is hashed together with the new address, so it can't be used to switch to a different one
const emailCodeHash = (email: string, code: string) => sha256(`staff-email:${email}:${code}`);

/** Step 1 checks the password and emails a code to the new address. Step 2 checks the code and switches. */
export async function changeEmail(prev: EmailState, f: FormData): Promise<EmailState> {
  const actor = await requireStaff();
  if (f.get("step") === "cancel") {
    await db.user.update({ where: { id: actor.id }, data: { otpHash: null, otpExpiresAt: null, otpAttempts: 0 } });
    return null;
  }
  const parsed = emailSchema.safeParse(f.get("email"));
  const pending = f.get("step") === "verify" ? prev?.pending : undefined;
  if (!parsed.success) return { error: "Enter a valid email address.", pending };
  const email = parsed.data;
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id } });

  if (f.get("step") === "verify") {
    const limited = await limit("verify", `email:${actor.id}`);
    if (limited) return { error: limited, pending };
    if (!user.otpHash || !user.otpExpiresAt || user.otpExpiresAt < new Date()) return { error: "This code has expired. Start again." };
    // Counted before the code is checked, so many guesses sent at the same moment can't slip past the cap
    const tries = await db.user.updateMany({ where: { id: user.id, otpAttempts: { lt: 5 } }, data: { otpAttempts: { increment: 1 } } });
    if (!tries.count) return { error: "Too many wrong codes. Start again." };
    if (!safeEqualHex(user.otpHash, emailCodeHash(email, str(f, "code", 10)))) return { error: "That code isn't right.", pending };
    if (await db.user.findUnique({ where: { email } })) return { error: "That email can't be used. Choose another." };
    const moved = await db.user.updateMany({
      where: { id: user.id, otpHash: user.otpHash },
      data: { email, otpHash: null, otpExpiresAt: null, otpAttempts: 0, resetHash: null, resetExpiresAt: null, tokenVersion: { increment: 1 } },
    });
    if (!moved.count) return { error: "This code has expired. Start again." };
    await createSession("admin", await db.user.findUniqueOrThrow({ where: { id: user.id } }));
    await audit(actor, "auth.email_change", `${user.email} → ${email}`);
    sendEmailLater({ to: user.email, ...templates.staffEmailChanged(email) });
    revalidatePath("/admin", "layout");
    return { ok: true, message: `Done. Sign in with ${email} from now on. Other sessions were signed out.` };
  }

  const limited = (await limit("login", `email:${actor.id}`)) ?? (await limitShared("device", `pw:${actor.id}`));
  if (limited) return { error: limited };
  if (!(await bcrypt.compare(str(f, "current", 128), user.password))) return { error: "Current password is incorrect." };
  if (email === user.email) return { error: "That's already your email." };
  if (await db.user.findUnique({ where: { email } })) return { error: "That email can't be used. Choose another." };
  if (user.otpSentAt && Date.now() - user.otpSentAt.getTime() < 60_000) return { error: "Please wait a minute before asking for another code." };
  const code = generateOtp();
  await db.user.update({
    where: { id: user.id },
    data: { otpHash: emailCodeHash(email, code), otpExpiresAt: new Date(Date.now() + 10 * 60_000), otpAttempts: 0, otpSentAt: new Date() },
  });
  if (!(await sendEmail({ to: email, ...templates.staffEmailCode(code) }))) {
    await db.user.update({ where: { id: user.id }, data: { otpHash: null, otpExpiresAt: null, otpSentAt: null } });
    return { error: "We couldn't send the code. Your email hasn't changed." };
  }
  return { pending: email };
}
