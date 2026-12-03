"use server";

import { isLocalPath } from "@/lib/utils";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { createSession, destroySession, requireCustomer } from "@/lib/auth";
import { limit, limitAccount } from "@/lib/rate-limit";
import { generateOtp, generateToken, passwordError, sha256, safeEqualHex } from "@/lib/security";
import { emailSchema, fd, firstError, loginSchema, otpSchema, profileSchema, registerSchema, resetSchema } from "@/lib/validation";
import { sendEmail, sendEmailLater, siteUrl, templates } from "@/lib/email";

export type AuthState = { error?: string; message?: string; email?: string } | null;

const OTP_TTL = 10 * 60_000;
const OTP_COOLDOWN = 60_000;
const MAX_OTP_ATTEMPTS = 5;
// Compared against when the email doesn't exist so response time doesn't reveal registered emails
let dummyHash: string | null = null;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync("not-a-real-password", 12));

function safeNext(next: unknown) {
  const n = String(next || "");
  return isLocalPath(n) ? n : "/account";
}

/* ---------- Register → email OTP ---------- */

export async function register(_: AuthState, f: FormData): Promise<AuthState> {
  const limited = await limit("otp");
  if (limited) return { error: limited };
  const parsed = registerSchema.safeParse(fd(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { name, email, phone, password } = parsed.data;

  const existing = await db.user.findUnique({ where: { email } });
  // Anti-enumeration: same vague message whether the email is taken by a verified account or a staff account
  if (existing && (existing.isVerified || existing.role !== "CUSTOMER")) {
    return { error: "We couldn't create an account with those details. If you already have one, sign in instead." };
  }
  if (existing?.otpSentAt && Date.now() - existing.otpSentAt.getTime() < OTP_COOLDOWN) {
    redirect(`/account/verify?email=${encodeURIComponent(email)}&sent=recent`);
  }

  const code = generateOtp();
  const data = {
    name,
    phone,
    password: await bcrypt.hash(password, 12),
    otpHash: sha256(code),
    otpExpiresAt: new Date(Date.now() + OTP_TTL),
    otpAttempts: 0,
    otpSentAt: new Date(),
  };
  if (existing) await db.user.update({ where: { id: existing.id }, data });
  else await db.user.create({ data: { ...data, email, role: "CUSTOMER", isVerified: false } });

  // Wait for this one: sending people to a "check your email" page that never gets an email is a dead end
  if (!(await sendEmail({ to: email, ...templates.otp(name.split(" ")[0], code) }))) {
    await db.user.update({ where: { email }, data: { otpHash: null, otpSentAt: null } });
    return { error: "We couldn't send your verification code. Please try again in a few minutes." };
  }
  redirect(`/account/verify?email=${encodeURIComponent(email)}${f.get("next") ? `&next=${encodeURIComponent(safeNext(f.get("next")))}` : ""}`);
}

export async function verifyOtp(_: AuthState, f: FormData): Promise<AuthState> {
  const limited = await limit("verify");
  if (limited) return { error: limited };
  const parsed = otpSchema.safeParse(fd(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { email, code } = parsed.data;

  const user = await db.user.findUnique({ where: { email } });
  if (!user || user.isVerified || user.role !== "CUSTOMER" || !user.otpHash || !user.otpExpiresAt) {
    return { error: "This code is invalid or has expired. Request a new one." };
  }
  if (user.otpExpiresAt < new Date()) return { error: "This code has expired. Request a new one." };

  if (!safeEqualHex(user.otpHash, sha256(code))) {
    // Per-account cap so the 6-digit code can't be brute-forced from many IPs
    const { otpAttempts: attempts } = await db.user.update({ where: { id: user.id }, data: { otpAttempts: { increment: 1 } } });
    if (attempts >= MAX_OTP_ATTEMPTS) {
      await db.user.update({ where: { id: user.id }, data: { otpHash: null, otpExpiresAt: null, otpAttempts: 0 } });
      return { error: "Too many wrong codes. Please request a new code." };
    }
    return { error: `That code isn't right. ${MAX_OTP_ATTEMPTS - attempts} attempts left.` };
  }

  const verified = await db.user.update({
    where: { id: user.id },
    data: { isVerified: true, otpHash: null, otpExpiresAt: null, otpAttempts: 0, lastLoginAt: new Date() },
  });
  await createSession("customer", verified);
  sendEmailLater({ to: verified.email, ...templates.welcome(verified.name.split(" ")[0], `${siteUrl()}/shop`) });
  redirect(safeNext(f.get("next")) === "/account" ? "/account?welcome=1" : safeNext(f.get("next")));
}

export async function resendOtp(_: AuthState, f: FormData): Promise<AuthState> {
  const limited = await limit("otp");
  if (limited) return { error: limited };
  const email = emailSchema.safeParse(f.get("email"));
  const generic = { message: "If that account is waiting for verification, a new code is on its way." };
  if (!email.success) return generic;
  const user = await db.user.findUnique({ where: { email: email.data } });
  if (!user || user.isVerified || user.role !== "CUSTOMER") return generic;
  if (user.otpSentAt && Date.now() - user.otpSentAt.getTime() < OTP_COOLDOWN) return { error: "Please wait a minute before requesting another code." };
  const code = generateOtp();
  await db.user.update({ where: { id: user.id }, data: { otpHash: sha256(code), otpExpiresAt: new Date(Date.now() + OTP_TTL), otpAttempts: 0, otpSentAt: new Date() } });
  sendEmailLater({ to: user.email, ...templates.otp(user.name.split(" ")[0], code) });
  return generic;
}

/* ---------- Login / logout ---------- */

export async function login(_: AuthState, f: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse(fd(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { email, password } = parsed.data;
  const limited = (await limit("login")) || (await limit("login", email)) || (await limitAccount(email));
  if (limited) return { error: limited };

  const user = await db.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.password ?? getDummyHash());
  if (!user || !ok || user.role !== "CUSTOMER") return { error: "Incorrect email or password." };
  if (!user.isActive) return { error: "This account has been deactivated. Please contact support." };
  if (!user.isVerified) redirect(`/account/verify?email=${encodeURIComponent(email)}`);

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession("customer", user);
  redirect(safeNext(f.get("next")));
}

export async function logout() {
  await destroySession("customer");
  redirect("/");
}

/* ---------- Forgot / reset password ---------- */

export async function forgotPassword(_: AuthState, f: FormData): Promise<AuthState> {
  const limited = await limit("reset");
  if (limited) return { error: limited };
  const generic = { message: "If an account exists for that email, we've sent a link to reset your password. It's valid for 30 minutes." };
  const email = emailSchema.safeParse(f.get("email"));
  if (!email.success) return { error: "Enter a valid email address." };
  const user = await db.user.findUnique({ where: { email: email.data } });
  if (!user || !user.isVerified || !user.isActive || user.role !== "CUSTOMER") return generic;
  const token = generateToken();
  await db.user.update({ where: { id: user.id }, data: { resetHash: sha256(token), resetExpiresAt: new Date(Date.now() + 30 * 60_000) } });
  sendEmailLater({ to: user.email, ...templates.reset(user.name.split(" ")[0], `${siteUrl()}/account/reset?token=${token}`) });
  return generic;
}

export async function resetPassword(_: AuthState, f: FormData): Promise<AuthState> {
  const limited = await limit("reset");
  if (limited) return { error: limited };
  const parsed = resetSchema.safeParse(fd(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const user = await db.user.findFirst({ where: { resetHash: sha256(parsed.data.token), resetExpiresAt: { gt: new Date() } } });
  if (!user || !user.isActive || user.role !== "CUSTOMER") return { error: "This reset link is invalid or has expired. Request a new one." };
  const updated = await db.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(parsed.data.password, 12), resetHash: null, resetExpiresAt: null, tokenVersion: { increment: 1 } },
  });
  await createSession("customer", updated);
  redirect("/account?reset=1");
}

/* ---------- Profile ---------- */

export async function updateProfile(_: AuthState, f: FormData): Promise<AuthState> {
  const user = await requireCustomer();
  const parsed = profileSchema.safeParse(fd(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  await db.user.update({ where: { id: user.id }, data: parsed.data });
  revalidatePath("/account");
  return { message: "Details saved." };
}

export async function changeCustomerPassword(_: AuthState, f: FormData): Promise<AuthState> {
  const user = await requireCustomer();
  const limited = await limit("login", user.email);
  if (limited) return { error: limited };
  const current = String(f.get("current") || "");
  const next = String(f.get("next") || "");
  const err = passwordError(next);
  if (err) return { error: err };
  const full = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await bcrypt.compare(current, full.password))) return { error: "Your current password is incorrect." };
  // Bumping tokenVersion signs out every other device
  const updated = await db.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(next, 12), resetHash: null, resetExpiresAt: null, tokenVersion: { increment: 1 } } });
  await createSession("customer", updated);
  return { message: "Password updated. Other devices have been signed out." };
}
