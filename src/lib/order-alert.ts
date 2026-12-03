import "server-only";
import { after } from "next/server";
import { db } from "./db";
import { sendEmail, siteUrl, templates } from "./email";

export const ORDER_ALERT_KEY = "orderAlertEmail";

/** Kept out of StoreSettings so this private address never reaches the public pages. */
export async function getOrderAlertEmail() {
  return (await db.setting.findUnique({ where: { key: ORDER_ALERT_KEY } }))?.value ?? "";
}

type NewOrder = { id: string; number: number; name: string; city: string; total: string; items: { name: string; size: string; color: string; quantity: number }[] };

/** Tells the store about a new order after the customer has their reply. A failure here never affects the order. */
export function alertNewOrder(order: NewOrder) {
  after(async () => {
    try {
      const saved = await getOrderAlertEmail();
      const to = saved ? [saved] : (await db.user.findMany({ where: { role: "SUPERADMIN", isActive: true }, select: { email: true } })).map((u) => u.email);
      const mail = templates.newOrder({ ...order, url: `${siteUrl()}/admin/orders/${order.id}` });
      for (const address of to) await sendEmail({ to: address, ...mail });
    } catch (e) {
      console.error("[order-alert]", (e as Error).message);
    }
  });
}
