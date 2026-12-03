/**
 * Sets a new password for a staff account. Run it on your own computer: npx tsx prisma/reset-admin.ts
 * It uses the database in .env. Typing is hidden and nothing is saved except the hashed password.
 */
import { createInterface } from "readline";
import { Writable } from "stream";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { passwordError } from "../src/lib/security";

const db = new PrismaClient();
let hide = false;
const out = new Writable({ write(chunk, _enc, done) { if (!hide) process.stdout.write(chunk); done(); } });
const rl = createInterface({ input: process.stdin, output: out, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();

async function ask(question: string, secret = false) {
  process.stdout.write(question);
  hide = secret;
  const { value, done } = await lines.next();
  hide = false;
  if (secret) process.stdout.write("\n");
  if (done) throw new Error("Cancelled. Nothing was changed.");
  return String(value);
}

async function main() {
  const staff = await db.user.findMany({ where: { role: { not: "CUSTOMER" } }, orderBy: { createdAt: "asc" } });
  if (!staff.length) throw new Error("There are no staff accounts in this database.");
  console.log("\nStaff accounts:");
  staff.forEach((u, i) => console.log(`  ${i + 1}. ${u.email} (${u.role}${u.isActive ? "" : ", turned off"})`));

  const user = staff[Number((await ask("\nType the number of your account and press Enter: ")).trim()) - 1];
  if (!user) throw new Error("That number isn't in the list. Nothing was changed.");

  const password = await ask("New password (it stays invisible while you type): ", true);
  const problem = password.length < 12 ? "Use at least 12 characters." : passwordError(password);
  if (problem) throw new Error(`${problem} Nothing was changed.`);
  if ((await ask("Type it again: ", true)) !== password) throw new Error("The two passwords don't match. Nothing was changed.");

  await db.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(password, 12), resetHash: null, resetExpiresAt: null, tokenVersion: { increment: 1 } } });
  console.log(`\nDone. Sign in with ${user.email} and your new password.`);
}

main()
  .catch((e) => { console.error(`\n${(e as Error).message}`); process.exitCode = 1; })
  .finally(async () => { rl.close(); await db.$disconnect(); });
