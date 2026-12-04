import "server-only";
import { randomBytes } from "crypto";
import { cookies, headers } from "next/headers";
import { db } from "./db";
import { cookieFlags } from "./auth";
import { sendEmail, templates } from "./email";
import { limitShared } from "./rate-limit";
import { generateOtp, safeEqualHex, sha256 } from "./security";

// Staff sign in with their password and then a code emailed to them, on any browser that hasn't signed in before.
// A stolen password alone is not enough.

const COOKIE = "bb_admin_code";
const LIFE = 10 * 60_000;
const MAX_TRIES = 5;

/** Set ADMIN_EMAIL_CODE=off only if email stops working and you need to get back in. */
export const emailCodeOn = () => process.env.ADMIN_EMAIL_CODE !== "off";

const rowId = (value: string) => sha256(`admin-code:${value}`);
// Tied to this browser and to the password at the time, so a password change cancels it
const codeHash = (id: string, user: { id: string; tokenVersion: number }, code: string) => sha256(`admin-code:${id}:${user.id}:${user.tokenVersion}:${code}`);

async function thisBrowser() {
  const value = (await cookies()).get(COOKIE)?.value ?? "";
  return /^[a-f0-9]{64}$/.test(value) ? rowId(value) : null;
}

/** A short description like "Chrome on Windows", for the emails. */
export async function deviceName() {
  const ua = (await headers()).get("user-agent") ?? "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "A browser";
  const os = /iPhone|iPad/.test(ua) ? "an iPhone or iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) ? "a Mac" : /Linux/.test(ua) ? "Linux" : "an unknown device";
  return `${browser} on ${os}`;
}

type Staff = { id: string; email: string; tokenVersion: number };

async function mail(user: Staff, id: string) {
  const code = generateOtp();
  await db.adminCode.update({ where: { id }, data: { codeHash: codeHash(id, user, code), attempts: 0, sentAt: new Date(), expiresAt: new Date(Date.now() + LIFE) } });
  return sendEmail({ to: user.email, ...templates.staffSignInCode(code, await deviceName()) });
}

const mailLimit = async (user: Staff) =>
  (await limitShared("codeGap", `admin-code:${user.id}`)) ?? (await limitShared("codeMail", `admin-code:${user.id}`)) ?? (await limitShared("codeMailDay", `admin-code:${user.id}`));

/** Called after the right password. Emails a code for this browser. Returns an error message, or null when a code is waiting. */
export async function startAdminCode(user: Staff): Promise<string | null> {
  // This browser asked a moment ago: the code it has still works
  const id = await thisBrowser();
  const row = id ? await db.adminCode.findUnique({ where: { id } }) : null;
  if (row && row.userId === user.id && row.attempts < MAX_TRIES && row.expiresAt > new Date() && Date.now() - row.sentAt.getTime() < 60_000) return null;

  const full = await mailLimit(user);
  if (full) return full;
  const value = randomBytes(32).toString("hex");
  const newId = rowId(value);
  // One waiting code per person. Asking again replaces it
  await db.adminCode.deleteMany({ where: { OR: [{ userId: user.id }, { expiresAt: { lt: new Date() } }] } });
  await db.adminCode.create({ data: { id: newId, userId: user.id, codeHash: "", expiresAt: new Date(Date.now() + LIFE) } });
  if (!(await mail(user, newId))) {
    await db.adminCode.deleteMany({ where: { id: newId } });
    return "We couldn't send your sign-in code. Please try again in a few minutes.";
  }
  (await cookies()).set(COOKIE, value, { ...cookieFlags, path: "/admin/login", maxAge: LIFE / 1000 });
  return null;
}

const expired = "This code has expired. Sign in again to get a new one.";

/** Sends a fresh code to the same browser. */
export async function resendAdminCode(): Promise<string | null> {
  const id = await thisBrowser();
  const row = id ? await db.adminCode.findUnique({ where: { id } }) : null;
  if (!id || !row || row.expiresAt < new Date()) return expired;
  const user = await db.user.findUnique({ where: { id: row.userId }, select: { id: true, email: true, tokenVersion: true, isActive: true } });
  if (!user?.isActive) return expired;
  const full = await mailLimit(user);
  if (full) return full;
  return (await mail(user, id)) ? null : "We couldn't send your sign-in code. Please try again in a few minutes.";
}

/** Checks the code typed in this browser. Gives back whose it was, once. */
export async function checkAdminCode(code: string): Promise<{ userId: string } | { error: string }> {
  const id = await thisBrowser();
  const row = id ? await db.adminCode.findUnique({ where: { id } }) : null;
  if (!id || !row || !row.codeHash || row.expiresAt < new Date()) return { error: expired };
  // Counted before the code is checked, so many guesses sent at the same moment can't slip past the cap
  const tries = await db.adminCode.updateMany({ where: { id, attempts: { lt: MAX_TRIES } }, data: { attempts: { increment: 1 } } });
  if (!tries.count) return { error: "Too many wrong codes. Sign in again to get a new one." };
  const user = await db.user.findUnique({ where: { id: row.userId }, select: { id: true, tokenVersion: true } });
  if (!user || !/^\d{6}$/.test(code) || !safeEqualHex(row.codeHash, codeHash(id, user, code))) return { error: "That code isn't right. Check the latest email." };
  // Removed in the same step it is checked, so it works only once
  const used = await db.adminCode.deleteMany({ where: { id, codeHash: row.codeHash } });
  if (!used.count) return { error: expired };
  (await cookies()).set(COOKIE, "", { ...cookieFlags, path: "/admin/login", maxAge: 0 });
  return { userId: user.id };
}

/** Whether this browser is in the middle of signing in, for the code page. */
export async function waitingForCode() {
  const id = await thisBrowser();
  if (!id) return false;
  const row = await db.adminCode.findUnique({ where: { id }, select: { expiresAt: true } });
  return !!row && row.expiresAt > new Date();
}
