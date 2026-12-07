/**
 * Loads a backup file (Admin > Settings > Download backup) into a NEW, EMPTY database.
 *
 *   RESTORE_DATABASE_URL="postgresql://..." npm run restore -- bellabare-backup-2026-12-04.json
 *
 * - It only ever writes to RESTORE_DATABASE_URL, never to the DATABASE_URL in .env.
 * - It refuses to touch a database that already has users, products, orders or settings,
 *   so it can't overwrite a live store.
 * - Passwords are not in backups: everyone sets a new one with "Forgot password?" afterwards.
 * - Product photos stay in Vercel Blob; the backup keeps their links.
 */
import { execSync } from "child_process";
import { randomBytes } from "crypto";
import { readFileSync } from "fs";
import bcrypt from "bcryptjs";
import { Prisma, PrismaClient } from "@prisma/client";

/** Table name in the backup file, and the Prisma model it goes into. Parents come before the rows that point at them. */
const ORDER: [string, Prisma.ModelName][] = [
  ["users", "User"],
  ["categories", "Category"],
  ["products", "Product"],
  ["reviews", "Review"],
  ["customers", "Customer"],
  ["orders", "Order"],
  ["orderItems", "OrderItem"],
  ["coupons", "Coupon"],
  ["supportMessages", "SupportMessage"],
  ["supportNotes", "SupportNote"],
  ["savedBags", "SavedBag"],
  ["emailOptOuts", "EmailOptOut"],
  ["accounts", "Account"],
  ["expenses", "Expense"],
  ["partners", "Partner"],
  ["investments", "Investment"],
  ["suppliers", "Supplier"],
  ["purchases", "Purchase"],
  ["purchaseItems", "PurchaseItem"],
  ["supplierPayments", "SupplierPayment"],
  ["profitPayouts", "ProfitPayout"],
  ["auditLogs", "AuditLog"],
  ["subscribers", "Subscriber"],
  ["settings", "Setting"],
];

const stop = (message: string): never => {
  console.error(`\nStopped: ${message}\n`);
  process.exit(1);
};

/** Keeps only the columns this version of the store has, so an older or newer backup still loads. */
export function keepKnownColumns(rows: unknown[], model: Prisma.ModelName): Record<string, unknown>[] {
  const fields = Prisma.dmmf.datamodel.models.find((m) => m.name === model)!.fields.filter((f) => f.kind === "scalar" || f.kind === "enum");
  const names = new Set(fields.map((f) => f.name));
  return rows
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => Object.fromEntries(Object.entries(r).filter(([k, v]) => names.has(k) && v !== undefined)));
}

async function main() {
  const file = process.argv[2];
  const url = process.env.RESTORE_DATABASE_URL;
  if (!file) stop('say which backup file to load, like: npm run restore -- bellabare-backup-2026-12-04.json');
  if (!url || !/^postgres(ql)?:\/\//.test(url)) stop("set RESTORE_DATABASE_URL to the connection string of the new, empty database.");

  let backup: { app?: string; createdAt?: string; tables?: Record<string, unknown[]> };
  try {
    backup = JSON.parse(readFileSync(file!, "utf8"));
  } catch {
    return stop(`couldn't read ${file} as a backup file.`);
  }
  if (backup.app !== "Bellabare" || !backup.tables || typeof backup.tables !== "object") stop("that file isn't a Bellabare backup.");
  const tables = backup.tables!;

  // Create the tables in the new database, using this version's layout
  const env = { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url };
  console.log("Creating the tables in the new database…");
  execSync("npx prisma db push --skip-generate", { stdio: "inherit", env });

  const db = new PrismaClient({ datasources: { db: { url } } });
  try {
    const [users, products, orders, settings] = await Promise.all([db.user.count(), db.product.count(), db.order.count(), db.setting.count()]);
    if (users || products || orders || settings) {
      stop(`that database isn't empty (${users} users, ${products} products, ${orders} orders). Restores only go into a brand new database, so nothing gets overwritten.`);
    }

    // Nobody can sign in with this: it's the hash of a random value that is thrown away
    const locked = await bcrypt.hash(randomBytes(32).toString("hex"), 10);

    await db.$transaction(
      async (tx) => {
        for (const [key, model] of ORDER) {
          let rows = keepKnownColumns(Array.isArray(tables[key]) ? tables[key] : [], model);
          if (model === "User") rows = rows.map((r) => ({ ...r, password: locked, tokenVersion: Number(r.tokenVersion ?? 0) + 1 }));
          if (!rows.length) continue;
          const delegate = (tx as unknown as Record<string, { createMany: (a: { data: unknown[] }) => Promise<{ count: number }> }>)[model[0].toLowerCase() + model.slice(1)];
          for (let i = 0; i < rows.length; i += 500) await delegate.createMany({ data: rows.slice(i, i + 500) });
          console.log(`  ${key}: ${rows.length}`);
        }
      },
      { timeout: 10 * 60 * 1000, maxWait: 60 * 1000 },
    );
  } finally {
    await db.$disconnect();
  }

  console.log(`
Done. The backup from ${backup.createdAt ?? "an unknown date"} is in the new database.
Next:
  1. In Vercel > Settings > Environment Variables, set DATABASE_URL and DATABASE_URL_UNPOOLED to the new database.
  2. Redeploy.
  3. Everyone, including you, sets a new password with "Forgot password?".
`);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/restore.ts")) main();
