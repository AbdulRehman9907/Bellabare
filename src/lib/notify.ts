import "server-only";
import { after } from "next/server";
import { db } from "./db";
import { sendEmail, siteUrl, templates } from "./email";
import { limitShared } from "./rate-limit";
import { getSettings } from "./settings";

export const ORDER_ALERT_KEY = "orderAlertEmail";
export const REVIEW_REQUESTS_KEY = "emailReviewRequests";
export const BAG_REMINDERS_KEY = "emailBagReminders";

/** Kept out of StoreSettings so these never reach the public pages. */
export async function getEmailSettings() {
  const rows = await db.setting.findMany({ where: { key: { in: [ORDER_ALERT_KEY, REVIEW_REQUESTS_KEY, BAG_REMINDERS_KEY] } } });
  const get = (key: string) => rows.find((r) => r.key === key)?.value;
  return { alertEmail: get(ORDER_ALERT_KEY) ?? "", reviewRequests: get(REVIEW_REQUESTS_KEY) !== "off", bagReminders: get(BAG_REMINDERS_KEY) !== "off" };
}

type Mail = ReturnType<(typeof templates)["newOrder"]>;

/** Emails the store owner. Runs after the visitor has their reply, and a failure never affects what they did. */
function alertOwner(build: () => Promise<Mail | null>) {
  after(async () => {
    try {
      const mail = await build();
      if (!mail) return;
      const { alertEmail } = await getEmailSettings();
      const to = alertEmail ? [alertEmail] : (await db.user.findMany({ where: { role: "SUPERADMIN", isActive: true }, select: { email: true } })).map((u) => u.email);
      for (const address of to) await sendEmail({ to: address, ...mail });
    } catch (e) {
      console.error("[alert]", (e as Error).message);
    }
  });
}

type NewOrder = { id: string; number: number; name: string; city: string; total: string; items: { name: string; size: string; color: string; quantity: number }[] };

export function alertNewOrder(order: NewOrder) {
  alertOwner(async () => {
    if (await limitShared("orderAlertsDay", "all")) return null;
    return templates.newOrder({ ...order, url: `${siteUrl()}/admin/orders/${order.id}` });
  });
}

export function alertSupport(m: { name: string; subject: string; message: string }) {
  alertOwner(async () => {
    // A flood of fake messages must not use up the email allowance that sign-up codes need
    if ((await limitShared("supportAlerts", "all")) || (await limitShared("supportAlertsDay", "all"))) return null;
    return templates.newSupport({ ...m, url: `${siteUrl()}/admin/support` });
  });
}

/** One email when an order takes a product from above the low stock level to at or below it. */
export function alertLowStock(items: { productId: string; quantity: number }[]) {
  alertOwner(async () => {
    const sold = new Map<string, number>();
    for (const i of items) sold.set(i.productId, (sold.get(i.productId) ?? 0) + i.quantity);
    const [{ lowStockThreshold }, products] = await Promise.all([getSettings(), db.product.findMany({ where: { id: { in: [...sold.keys()] } }, select: { id: true, name: true, stock: true } })]);
    const low = products.filter((p) => p.stock <= lowStockThreshold && p.stock + (sold.get(p.id) ?? 0) > lowStockThreshold);
    if (!low.length || (await limitShared("stockAlertsDay", "all"))) return null;
    return templates.lowStock({ items: low, url: `${siteUrl()}/admin/products` });
  });
}
