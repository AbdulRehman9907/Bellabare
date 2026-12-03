/**
 * Removes the sample data that seed.ts creates. Run it on your own computer: npx tsx prisma/clear-demo.ts
 * It shows what it found first, and deletes nothing unless you type DELETE.
 * Only rows that still match the sample data are removed. Products, categories, staff and settings are kept.
 */
import { createInterface } from "readline/promises";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const EMAILS = ["ayesha", "sara", "hira", "bilal", "mahnoor", "usman", "zainab", "fatima"].map((n) => `${n}@example.com`);
const PHONE = "+92 300 1234567";
const REVIEWERS = ["Ayesha K.", "Sara A.", "Hira M.", "Mahnoor A.", "Zainab H."];
const REVIEWS = [
  ["Finally a bra that fits", "Comfortable all day and doesn't show under fitted shirts. Ordered a second colour."],
  ["Soft and well made", "The fabric is really soft and has held up well after many washes."],
  ["True to size", "Fits exactly as the size guide said. Packaging was very discreet too."],
  ["Lovely quality", "Looks more expensive than it is. Delivery took three days to Karachi."],
].map(([title, comment]) => ({ title, comment, userId: null, name: { in: REVIEWERS } }));
const COUPONS = [
  { code: "WELCOME10", type: "PERCENTAGE", value: 10 },
  { code: "FREESHIP", type: "FREE_SHIPPING", value: 0 },
  { code: "BRIDAL500", type: "FIXED", value: 500 },
];
const EXPENSES = [
  { title: "Fabric restock — cotton & modal", amount: 42000 },
  { title: "Instagram ads", amount: 12000, recipient: "Meta" },
  { title: "TCS courier invoice", amount: 6800 },
  { title: "Packaging boxes", amount: 3500 },
].map((e) => ({ ...e, loggedBy: "Store Owner" }));
const ACCOUNTS = [
  { name: "Meezan Business", accountNumber: "****4821", balance: 185000 },
  { name: "Cash drawer", accountNumber: "", balance: 22000 },
  { name: "JazzCash", accountNumber: "0300****567", balance: 9500 },
];
const INVESTMENTS = [
  { partner: { name: "Partner A" }, amount: 300000, notes: "Initial capital" },
  { partner: { name: "Partner B" }, amount: 200000, notes: "Initial capital" },
];
const MESSAGES = [
  { email: "hira@example.com", subject: "Size exchange" },
  { email: "bilal@example.com", subject: "Delivery time to Quetta" },
];

async function find() {
  const [reviews, coupons, orders, messages, expenses, investments] = await Promise.all([
    db.review.findMany({ where: { OR: REVIEWS } }),
    db.coupon.findMany({ where: { OR: COUPONS } }),
    db.order.findMany({ where: { email: { in: EMAILS }, phone: PHONE, number: { gte: 1001, lte: 1022 }, source: "WEB", userId: null } }),
    db.supportMessage.findMany({ where: { OR: MESSAGES } }),
    db.expense.findMany({ where: { OR: EXPENSES } }),
    db.investment.findMany({ where: { OR: INVESTMENTS } }),
  ]);
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
  // Only when nothing real is attached to them
  const [customers, accounts, partners] = await Promise.all([
    db.customer.findMany({ where: { email: { in: EMAILS }, phone: PHONE, orders: { every: { id: { in: ids(orders) } } } } }),
    db.account.findMany({ where: { OR: ACCOUNTS, expenses: { every: { id: { in: ids(expenses) } } } } }),
    db.partner.findMany({ where: { name: { in: ["Partner A", "Partner B"] }, investments: { every: { id: { in: ids(investments) } } } } }),
  ]);
  return { reviews, coupons, orders, customers, messages, expenses, investments, accounts, partners };
}

async function main() {
  const d = await find();
  const rows: [string, string[]][] = [
    ["Reviews", d.reviews.map((r) => `${r.title} (${r.name})`)],
    ["Coupons", d.coupons.map((c) => c.code)],
    ["Orders", d.orders.map((o) => `BB-${o.number} ${o.name}`)],
    ["Customers", d.customers.map((c) => c.email)],
    ["Support messages", d.messages.map((m) => `${m.subject} (${m.name})`)],
    ["Expenses", d.expenses.map((e) => e.title)],
    ["Investments", d.investments.map((i) => String(i.amount))],
    ["Money accounts", d.accounts.map((a) => a.name)],
    ["Partners", d.partners.map((p) => p.name)],
  ];
  console.log("\nSample data found:");
  for (const [name, list] of rows) console.log(`\n${name}: ${list.length}${list.length ? `\n  ${list.join("\n  ")}` : ""}`);
  if (rows.every(([, list]) => !list.length)) return console.log("\nNothing to delete.");

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question("\nThis deletes everything listed above. Type DELETE and press Enter, or just press Enter to stop: ");
  rl.close();
  if (answer.trim() !== "DELETE") return console.log("Stopped. Nothing was deleted.");

  const where = (list: { id: string }[]) => ({ where: { id: { in: list.map((x) => x.id) } } });
  // All or nothing: if one step fails, everything is put back
  await db.$transaction(async (tx) => {
    await tx.review.deleteMany(where(d.reviews));
    for (const productId of new Set(d.reviews.map((r) => r.productId))) {
      const left = await tx.review.aggregate({ where: { productId, approved: true }, _avg: { rating: true }, _count: true });
      await tx.product.update({ where: { id: productId }, data: { rating: Math.round((left._avg.rating ?? 0) * 10) / 10, numReviews: left._count } });
    }
    await tx.coupon.deleteMany(where(d.coupons));
    await tx.order.deleteMany(where(d.orders));
    await tx.customer.deleteMany(where(d.customers));
    await tx.supportMessage.deleteMany(where(d.messages));
    await tx.expense.deleteMany(where(d.expenses));
    await tx.investment.deleteMany(where(d.investments));
    await tx.account.deleteMany(where(d.accounts));
    await tx.partner.deleteMany(where(d.partners));
  }, { timeout: 60_000 });
  console.log("\nDone. The sample data is gone.");
}

main()
  .catch((e) => { console.error(`\nNothing was deleted. ${(e as Error).message}`); process.exitCode = 1; })
  .finally(() => db.$disconnect());
