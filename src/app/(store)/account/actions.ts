"use server";

import { isLocalPath } from "@/lib/utils";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { createSession, destroySession, knownDevice, requireCustomer } from "@/lib/auth";
import { limit, limitAccount, limitShared } from "@/lib/rate-limit";
import { generateToken, passwordError, sha256, safeEqualHex } from "@/lib/security";
import { emailSchema, fd, firstError, loginSchema, otpSchema, profileSchema, registerSchema, resetSchema } from "@/lib/validation";
import { sendEmail, sendEmailLater, siteUrl, templates } from "@/lib/email";
import { firstName } from "@/lib/input";
import { pendingSignup, saveSignup, signupCodeHash, signupEmail, takeSignup } from "@/lib/signup";

export type AuthState = { error?: string; message?: string; email?: string } | null;

const MAX_OTP_ATTEMPTS = 5;
// Compared against when the email doesn't exist so response time doesn't reveal registered emails
let dummyHash: string | null = null;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync("not-a-real-password", 12));

function safeNext(next: unknown) {
  const n = String(next || "");
  return isLocalPath(n) ? n : "/account";
}

/* ---------- Register → email OTP ---------- */

/** Counted per address whether or not it has an account, so the answer never reveals which. */
async function signupMailLimit(email: string) {
  return (await limit("otpDay")) ?? (await limitShared("codeMail", `signup:${email}`)) ?? (await limitShared("codeMailDay", `signup:${email}`)) ?? (await limitShared("accountMail", "all"));
}

export async function register(_: AuthState, f: FormData): Promise<AuthState> {
  const limited = await limit("otp");
  if (limited) return { error: limited };
  const parsed = registerSchema.safeParse(fd(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { name, email, phone, password } = parsed.data;

  const page = `/account/verify?email=${encodeURIComponent(email)}${f.get("next") ? `&next=${encodeURIComponent(safeNext(f.get("next")))}` : ""}`;
  const id = await saveSignup({ name, email, phone, password: await bcrypt.hash(password, 12) });
  if (await limitShared("codeGap", `signup:${email}`)) redirect(`${page}&sent=recent`);
  const full = await signupMailLimit(email);
  if (full) return { error: full };
  // Wait for this one: sending people to a "check your email" page that never gets an email is a dead end
  if (!(await sendEmail(await signupEmail(id, email, name)))) {
    return { error: "We couldn't send your verification code. Please try again in a few minutes." };
  }
  redirect(page);
}

export async function verifyOtp(_: AuthState, f: FormData): Promise<AuthState> {
  const limited = await limit("verify");
  if (limited) return { error: limited };
  const parsed = otpSchema.safeParse(fd(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { email, code } = parsed.data;

  const wrong = { error: "That code isn't right or has expired. Check it, or ask for a new one." };
  const signup = await pendingSignup();
  if (!signup || signup.email !== email) return wrong;
  // Counted before the code is checked, so many guesses sent at the same moment can't slip past the cap
  const { count } = await db.pendingSignup.updateMany({ where: { id: signup.id, attempts: { lt: MAX_OTP_ATTEMPTS } }, data: { attempts: { increment: 1 } } });
  if (!count) return { error: "Too many wrong codes. Please ask for a new one." };
  if (!signup.codeHash || !signup.codeExpiresAt || signup.codeExpiresAt < new Date()) return wrong;
  if (!safeEqualHex(signup.codeHash, signupCodeHash(signup.id, code))) return wrong;
  if (!(await takeSignup(signup.id, signup.codeHash))) return wrong;

  const details = { name: signup.name, phone: signup.phone, password: signup.password, isVerified: true, lastLoginAt: new Date() };
  const old = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (old) {
    // Only an account nobody has confirmed yet, never a real one
    const filled = await db.user.updateMany({ where: { id: old.id, isVerified: false, isActive: true, role: "CUSTOMER" }, data: { ...details, otpHash: null, otpExpiresAt: null, otpAttempts: 0 } });
    if (!filled.count) return wrong;
  }
  const user = old ? await db.user.findUniqueOrThrow({ where: { id: old.id } }) : await db.user.create({ data: { ...details, email, role: "CUSTOMER" } }).catch(() => null);
  if (!user) return wrong;

  await createSession("customer", user);
  sendEmailLater({ to: user.email, ...templates.welcome(firstName(user.name), `${siteUrl()}/shop`) });
  redirect(safeNext(f.get("next")) === "/account" ? "/account?welcome=1" : safeNext(f.get("next")));
}

export async function resendOtp(_: AuthState, f: FormData): Promise<AuthState> {
  const limited = await limit("otp");
  if (limited) return { error: limited };
  const signup = await pendingSignup();
  if (!signup || signup.email !== emailSchema.safeParse(f.get("email")).data) return { error: "Please sign up again on this device to get a new code." };
  const full = (await limitShared("codeGap", `signup:${signup.email}`)) ?? (await signupMailLimit(signup.email));
  if (full) return { error: full };
  sendEmailLater(await signupEmail(signup.id, signup.email, signup.name));
  return { message: "A new code is on its way." };
}

/* ---------- Login / logout ---------- */

export async function login(_: AuthState, f: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse(fd(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { email, password } = parsed.data;
  const limited = (await limit("login")) || (await limit("login", email));
  if (limited) return { error: limited };

  const user = await db.user.findUnique({ where: { email } });
  const busy = await limitAccount(email, await knownDevice("customer", user));
  if (busy) return { error: busy };
  const ok = await bcrypt.compare(password, user?.password ?? getDummyHash());
  if (!user || !ok || user.role !== "CUSTOMER") {
    // Signed up on this browser but hasn't entered the code yet
    const waiting = await pendingSignup();
    if (waiting?.email === email && (await bcrypt.compare(password, waiting.password))) redirect(`/account/verify?email=${encodeURIComponent(email)}`);
    return { error: "Incorrect email or password." };
  }
  if (!user.isActive) return { error: "This account has been deactivated. Please contact support." };
  if (!user.isVerified) {
    // Signed up before codes were tied to a browser. The password is proven, so they can ask for a code
    await saveSignup({ name: user.name, email, phone: user.phone, password: user.password });
    redirect(`/account/verify?email=${encodeURIComponent(email)}`);
  }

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
  const email = emailSchema.safeParse(f.get("email"));
  if (!email.success) return { error: "Enter a valid email address." };
  // All the work happens after the reply, so timing doesn't reveal who has an account
  after(async () => {
    try {
      const user = await db.user.findUnique({ where: { email: email.data } });
      if (!user || !user.isVerified || !user.isActive || user.role !== "CUSTOMER") return;
      // However many computers ask, one inbox can't be flooded
      const key = `reset:${user.email}`;
      if ((await limitShared("codeGap", key)) || (await limitShared("codeMail", key)) || (await limitShared("codeMailDay", key)) || (await limitShared("accountMail", "reset"))) return;
      const token = generateToken();
      await db.user.update({ where: { id: user.id }, data: { resetHash: sha256(token), resetExpiresAt: new Date(Date.now() + 30 * 60_000) } });
      await sendEmail({ to: user.email, ...templates.reset(firstName(user.name), `${siteUrl()}/account/reset?token=${token}`) });
    } catch (e) {
      console.error("[reset]", (e as Error).message);
    }
  });
  return { message: "If an account exists for that email, we've sent a link to reset your password. It's valid for 30 minutes." };
}

export async function resetPassword(_: AuthState, f: FormData): Promise<AuthState> {
  const limited = await limit("verify", "reset");
  if (limited) return { error: limited };
  const parsed = resetSchema.safeParse(fd(f));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const where = { resetHash: sha256(parsed.data.token), resetExpiresAt: { gt: new Date() }, isActive: true, role: "CUSTOMER" };
  const invalid = { error: "This reset link is invalid or has expired. Request a new one." };
  const user = await db.user.findFirst({ where });
  if (!user) return invalid;
  // The link is checked again in the update, so it can only be used once
  const { count } = await db.user.updateMany({
    where: { id: user.id, ...where },
    data: { password: await bcrypt.hash(parsed.data.password, 12), resetHash: null, resetExpiresAt: null, tokenVersion: { increment: 1 } },
  });
  if (!count) return invalid;
  await createSession("customer", await db.user.findUniqueOrThrow({ where: { id: user.id } }));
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
  const limited = (await limit("login", user.email)) ?? (await limitShared("device", `pw:${user.id}`));
  if (limited) return { error: limited };
  const current = String(f.get("current") || "").slice(0, 128);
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
