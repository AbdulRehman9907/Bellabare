import { timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { sendEmail, siteUrl, templates } from "@/lib/email";
import { firstName } from "@/lib/input";
import { getEmailSettings } from "@/lib/notify";
import { sha256 } from "@/lib/security";
import { unsubscribeUrl } from "@/lib/unsubscribe";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };
const DAY = 86_400_000;
const PER_RUN = 40; // leaves most of the daily email allowance for codes and orders

function allowed(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) return false;
  const given = Buffer.from(sha256(req.headers.get("authorization") ?? ""));
  return timingSafeEqual(given, Buffer.from(sha256(`Bearer ${secret}`)));
}

async function inGroups<T>(rows: T[], run: (row: T) => Promise<boolean>) {
  let sent = 0;
  for (let i = 0; i < rows.length; i += 5) sent += (await Promise.all(rows.slice(i, i + 5).map((r) => run(r).catch(() => false)))).filter(Boolean).length;
  return sent;
}

const optedOut = async (emails: string[]) => new Set((await db.emailOptOut.findMany({ where: { email: { in: emails } } })).map((r) => r.email));

async function reviewRequests(now: number) {
  const orders = await db.order.findMany({
    where: { status: "DELIVERED", refundAmount: 0, reviewAskedAt: null, deliveredAt: { gte: new Date(now - 14 * DAY), lte: new Date(now - 3 * DAY) } },
    include: { items: { include: { product: { select: { slug: true, name: true, active: true } } } } },
    orderBy: { deliveredAt: "asc" },
    take: PER_RUN,
  });
  const out = await optedOut(orders.map((o) => o.email.toLowerCase()));
  return inGroups(orders, async (o) => {
    // Claimed before sending, so two runs at once can't both email the customer
    const claim = await db.order.updateMany({ where: { id: o.id, reviewAskedAt: null }, data: { reviewAskedAt: new Date(now) } });
    const links = new Map(o.items.flatMap((i) => (i.product?.active ? [[i.product.slug, i.product.name] as const] : [])));
    if (!claim.count || out.has(o.email.toLowerCase()) || !links.size) return false;
    const products = [...links].map(([slug, name]) => ({ name, url: `${siteUrl()}/product/${slug}#reviews` }));
    const ok = await sendEmail({ to: o.email, ...templates.reviewRequest({ name: firstName(o.name), products, unsubscribe: unsubscribeUrl("o", o.id) }) });
    if (!ok) await db.order.update({ where: { id: o.id }, data: { reviewAskedAt: null } });
    return ok;
  });
}

async function bagReminders(now: number) {
  const bags = await db.savedBag.findMany({
    where: {
      count: { gt: 0 },
      changedAt: { gte: new Date(now - 7 * DAY), lte: new Date(now - 20 * 3_600_000) },
      OR: [{ remindedAt: null }, { remindedAt: { lt: new Date(now - 14 * DAY) } }],
      user: { isActive: true, isVerified: true, role: "CUSTOMER", orders: { none: { createdAt: { gte: new Date(now - 7 * DAY) } } } },
    },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { changedAt: "asc" },
    take: PER_RUN,
  });
  const emails = bags.map((b) => b.user.email.toLowerCase());
  const out = await optedOut(emails);
  // Orders placed without signing in count too
  const bought = await db.order.findMany({ where: { email: { in: emails }, createdAt: { gte: new Date(now - 7 * DAY) } }, select: { email: true } });
  for (const o of bought) out.add(o.email.toLowerCase());
  return inGroups(bags, async (b) => {
    const claim = await db.savedBag.updateMany({ where: { userId: b.userId, remindedAt: b.remindedAt }, data: { remindedAt: new Date(now) } });
    if (!claim.count || out.has(b.user.email.toLowerCase())) return false;
    const ok = await sendEmail({ to: b.user.email, ...templates.bagReminder({ name: firstName(b.user.name), url: `${siteUrl()}/cart`, unsubscribe: unsubscribeUrl("u", b.userId) }) });
    if (!ok) await db.savedBag.update({ where: { userId: b.userId }, data: { remindedAt: b.remindedAt } });
    return ok;
  });
}

/** Run once a day by Vercel (see vercel.json). Refuses everyone else. */
export async function GET(req: Request) {
  if (!allowed(req)) return new Response("Unauthorized", { status: 401, headers: NO_STORE });
  const now = Date.now();
  const old = { expiresAt: { lt: new Date(now) } };
  await Promise.all([db.session.deleteMany({ where: old }), db.pendingSignup.deleteMany({ where: old }), db.rateLimit.deleteMany({ where: old }), db.adminCode.deleteMany({ where: old })]);
  const on = await getEmailSettings();
  const reviews = on.reviewRequests ? await reviewRequests(now) : 0;
  const bags = on.bagReminders ? await bagReminders(now) : 0;
  return Response.json({ reviews, bags }, { headers: NO_STORE });
}
