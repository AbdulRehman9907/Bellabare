/**
 * Runs during the Vercel build (see "vercel-build" in package.json).
 * Loads the sample catalogue and first super admin ONLY when the database is brand new,
 * so a redeploy can never wipe live products, orders or customers.
 */
import { execSync } from "child_process";
import { PrismaClient } from "@prisma/client";
import { staffPasswordError } from "../src/lib/security";

const db = new PrismaClient();

async function main() {
  const [users, products, orders] = await Promise.all([db.user.count(), db.product.count(), db.order.count()]);
  if (users > 0 || products > 0 || orders > 0) {
    console.log(`Database already has data (${users} users, ${products} products, ${orders} orders): skipping seed.`);
    return;
  }

  const problem = staffPasswordError(process.env.ADMIN_PASSWORD ?? "");
  if (!process.env.ADMIN_EMAIL || problem) {
    throw new Error(`Set ADMIN_EMAIL and a strong ADMIN_PASSWORD in Vercel's environment variables, then redeploy. ${problem ?? ""}`);
  }

  console.log("Empty database: loading the sample catalogue and first super admin…");
  await db.$disconnect();
  execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
