import { db } from "@/lib/db";
import { getStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { can } from "@/lib/permissions";
import { limitShared } from "@/lib/rate-limit";
import { emailTime, sendEmailLater, templates } from "@/lib/email";

// A copy of all the store's data as one file, for the owner to keep somewhere safe.
// Passwords, sign-in codes and reset links are left out, so a lost file can't be used to sign in.

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (text: string, status: number) => new Response(text, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });

function sameSite(req: Request) {
  try {
    const origin = req.headers.get("origin");
    return !!origin && new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  // Only the button on our own Settings page, never a form on another website
  if (!sameSite(req)) return reply("Please use the Backup button on the Settings page.", 403);
  const me = await getStaff();
  if (!me || !can(me.role, "backup")) return reply("Only the store owner can download a backup.", 403);
  const limited = await limitShared("backup", me.id);
  if (limited) return reply(limited, 429);

  const [users, categories, products, reviews, customers, orders, orderItems, coupons, supportMessages, supportNotes, savedBags, emailOptOuts, accounts, expenses, partners, investments, auditLogs, subscribers, settings, suppliers, purchases, purchaseItems, supplierPayments, profitPayouts] = await Promise.all([
    db.user.findMany({ omit: { password: true, otpHash: true, resetHash: true, otpExpiresAt: true, resetExpiresAt: true, otpAttempts: true, otpSentAt: true } }),
    db.category.findMany(),
    db.product.findMany(),
    db.review.findMany(),
    db.customer.findMany(),
    db.order.findMany(),
    db.orderItem.findMany(),
    db.coupon.findMany(),
    db.supportMessage.findMany(),
    db.supportNote.findMany(),
    db.savedBag.findMany(),
    db.emailOptOut.findMany(),
    db.account.findMany(),
    db.expense.findMany(),
    db.partner.findMany(),
    db.investment.findMany(),
    db.auditLog.findMany(),
    db.subscriber.findMany(),
    db.setting.findMany(),
    db.supplier.findMany(),
    db.purchase.findMany(),
    db.purchaseItem.findMany(),
    db.supplierPayment.findMany(),
    db.profitPayout.findMany(),
  ]);
  const now = new Date();
  const file = JSON.stringify({
    app: "Bellabare",
    createdAt: now.toISOString(),
    note: "Full copy of the store's data. Passwords are not included: after a restore, everyone resets theirs with \"Forgot password?\". Product photos stay in Vercel Blob.",
    tables: { users, categories, products, reviews, customers, orders, orderItems, coupons, supportMessages, supportNotes, savedBags, emailOptOuts, accounts, expenses, partners, investments, auditLogs, subscribers, settings, suppliers, purchases, purchaseItems, supplierPayments, profitPayouts },
  });

  await audit(me, "backup.download", "", `${orders.length} orders, ${customers.length} customers`);
  // Every owner hears about it, so a backup taken by someone else doesn't go unnoticed
  const owners = await db.user.findMany({ where: { role: "SUPERADMIN", isActive: true }, select: { email: true }, take: 5 });
  for (const o of owners) sendEmailLater({ to: o.email, ...templates.backupTaken({ who: me.name, when: emailTime(now) }) });

  return new Response(file, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="bellabare-backup-${now.toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
