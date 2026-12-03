import "server-only";
import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { cookieFlags } from "./auth";
import { db } from "./db";
import { siteUrl, templates } from "./email";
import { firstName } from "./input";
import { generateOtp, sha256 } from "./security";

// A sign-up is kept apart from real accounts and tied to the browser that started it, until the emailed code is entered.
// So a stranger who signs up with someone else's email can't change that person's sign-up, or plant a password in it.

const COOKIE = "bb_signup";
const PATH = "/account";
const KEEP_DAYS = 1;
const CODE_MINUTES = 10;

type Details = { email: string; name: string; phone: string; password: string };

/** The code only fits the sign-up it was made for. */
export const signupCodeHash = (id: string, code: string) => sha256(`signup:${id}:${code}`);

/** The sign-up this browser started, if it is still waiting. */
export async function pendingSignup() {
  const key = (await cookies()).get(COOKIE)?.value ?? "";
  if (!/^[a-f0-9]{64}$/.test(key)) return null;
  const row = await db.pendingSignup.findUnique({ where: { id: sha256(key) } });
  return row && row.expiresAt > new Date() ? row : null;
}

/** Saves the details for this browser. A code it was already sent for the same email keeps working. */
export async function saveSignup(details: Details) {
  const expiresAt = new Date(Date.now() + KEEP_DAYS * 24 * 60 * 60_000);
  const mine = await pendingSignup();
  if (mine && mine.email === details.email) {
    const { count } = await db.pendingSignup.updateMany({ where: { id: mine.id }, data: { ...details, expiresAt } });
    if (count) return mine.id;
  }
  await db.pendingSignup.deleteMany({ where: { OR: [{ id: mine?.id ?? "" }, { expiresAt: { lt: new Date() } }] } });
  const key = randomBytes(32).toString("hex");
  const id = sha256(key);
  await db.pendingSignup.create({ data: { id, ...details, expiresAt } });
  (await cookies()).set(COOKIE, key, { ...cookieFlags, path: PATH, maxAge: KEEP_DAYS * 24 * 60 * 60 });
  return id;
}

/** Can only be used once: false when another request got there first. */
export async function takeSignup(id: string, codeHash: string) {
  const { count } = await db.pendingSignup.deleteMany({ where: { id, codeHash } });
  if (count) (await cookies()).delete({ name: COOKIE, path: PATH });
  return count > 0;
}

/** The email for a sign-up: a new code, or a note when the address already has an account. Visitors can't tell which. */
export async function signupEmail(id: string, email: string, name: string) {
  const user = await db.user.findUnique({ where: { email }, select: { role: true, isVerified: true, isActive: true } });
  const taken = !!user && (user.isVerified || !user.isActive || user.role !== "CUSTOMER");
  const code = generateOtp();
  await db.pendingSignup.updateMany({
    where: { id },
    data: { codeHash: taken ? null : signupCodeHash(id, code), codeExpiresAt: new Date(Date.now() + CODE_MINUTES * 60_000), attempts: 0 },
  });
  const mail = taken ? templates.accountExists({ staff: user.role !== "CUSTOMER", login: `${siteUrl()}/account/login`, forgot: `${siteUrl()}/account/forgot` }) : templates.otp(firstName(name), code);
  return { to: email, ...mail };
}
