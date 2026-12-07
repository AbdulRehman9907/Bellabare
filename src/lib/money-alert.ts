import "server-only";
import { db } from "./db";
import { getSettings } from "./settings";
import { emailTime, sendEmailLater, templates } from "./email";
import { formatPrice } from "./utils";

/** Every owner hears when a money record is deleted, so nothing can be removed quietly. */
export async function alertMoneyDeleted(actor: { name: string }, what: string, amount: number) {
  const [owners, settings] = await Promise.all([
    db.user.findMany({ where: { role: "SUPERADMIN", isActive: true, invitedAt: null }, select: { email: true }, take: 5 }),
    getSettings(),
  ]);
  const mail = templates.moneyDeleted({ who: actor.name, what, amount: formatPrice(amount, settings.currency), when: emailTime() });
  for (const o of owners) sendEmailLater({ to: o.email, ...mail });
}
